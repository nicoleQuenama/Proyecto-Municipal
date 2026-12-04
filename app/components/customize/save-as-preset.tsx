"use client";

import { useState } from "react";
import { hasPermission, useAuth } from "../auth/auth-context";
import { uploadMedia } from "../media/upload-media";
import { resolveOverride } from "../site/overrides";
import { useSite, useSiteDispatch } from "../site/site-context";
import type { BlockInstance, CanvasElement, ComponentDef, Page } from "../site/types";
import { uniqueComponentName } from "../site/unique-component-name";
import { resolveValue } from "../styles/resolve";
import { Collapsible } from "../ui/collapsible";

interface SaveAsPresetProps {
  page: Page;
  block: BlockInstance;
  def: ComponentDef;
}

/**
 * Construye un `ComponentDef` nuevo a partir de un bloque o de los elementos seleccionados dentro de él.
 * Si se guarda como `"template"`, queda disponible en Plantillas → Secciones.
 */
export function buildPresetFromSelection({
  name,
  target,
  page,
  block,
  def,
  selectedIds,
  resolve,
  thumbnail,
}: {
  name: string;
  target: "component" | "template";
  page: Page;
  block: BlockInstance;
  def: ComponentDef;
  selectedIds: string[];
  resolve: (value: string) => string | undefined;
  thumbnail?: string;
}): ComponentDef {
  const resolvedElements = def.elements.map((el) => {
    const ov = block.elements?.[el.id];
    return ov ? resolveOverride(el, ov, resolve) : { ...el };
  });

  const isPartial = selectedIds.length > 0 && selectedIds.length < resolvedElements.length;
  let elements: CanvasElement[];
  let width = block.size?.width ?? def.width;
  let height = block.size?.height ?? def.height;

  if (isPartial) {
    const pickedIds = new Set(selectedIds);
    // Incluir también hijos directos de contenedores seleccionados.
    for (const el of resolvedElements) {
      if (el.parentId && pickedIds.has(el.parentId)) pickedIds.add(el.id);
    }
    const subset = resolvedElements.filter((el) => pickedIds.has(el.id));
    const minX = Math.min(...subset.map((el) => el.x));
    const minY = Math.min(...subset.map((el) => el.y));
    const maxRight = Math.max(...subset.map((el) => el.x + el.width));
    const maxBottom = Math.max(...subset.map((el) => el.y + el.height));

    elements = subset.map((el) => ({
      ...el,
      x: Math.round(el.x - minX),
      y: Math.round(el.y - minY),
      parentId: el.parentId && pickedIds.has(el.parentId) ? el.parentId : undefined,
    }));
    width = Math.max(40, Math.round(maxRight - minX));
    height = Math.max(40, Math.round(maxBottom - minY));
  } else {
    elements = resolvedElements;
  }

  const keptIds = new Set(elements.map((el) => el.id));
  const links = Object.fromEntries(
    Object.entries(def.links ?? {}).filter(([id]) => keptIds.has(id)),
  );
  const styles = isPartial
    ? undefined
    : { ...(def.styles ?? {}), ...(block.custom ?? {}) };

  const count = elements.length;
  return {
    id: crypto.randomUUID(),
    name,
    description: `${count} ${count === 1 ? "elemento" : "elementos"} · ${width}×${height}`,
    category: isPartial ? "cards" : def.category,
    width,
    height,
    elements,
    links,
    ...(styles && Object.keys(styles).length > 0 ? { styles } : {}),
    custom: true,
    ...(target === "template" ? { codeKind: "template" as const, templateFor: "section" as const } : {}),
    ...(thumbnail ? { thumbnail } : {}),
  };
}

/** Intenta capturar una miniatura del bloque en el lienzo y subirla; si falla, devuelve `undefined` sin bloquear el guardado. */
async function captureBlockThumbnail(blockId: string): Promise<string | undefined> {
  const node = document.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(blockId)}"]`);
  if (!node) return undefined;
  try {
    const { toBlob } = await import("html-to-image");
    const blob = await toBlob(node, { pixelRatio: 1, skipFonts: true, backgroundColor: "#ffffff" });
    if (!blob) return undefined;
    const file = new File([blob], `plantilla-${Date.now()}.png`, { type: "image/png" });
    return await uploadMedia(file);
  } catch {
    return undefined;
  }
}

/** Sección del menú derecho del diseñador para guardar la selección actual como Componente o Plantilla. */
export function SaveAsPreset({ page, block, def }: SaveAsPresetProps) {
  const site = useSite();
  const dispatch = useSiteDispatch();
  const { currentUser } = useAuth();
  const canEdit = hasPermission(currentUser, "editContent");

  const selectedIds = site.selectedElementId
    ? [site.selectedElementId, ...(site.alsoSelectedIds ?? []).filter((id) => id !== site.selectedElementId)]
    : [];

  const defaultName = selectedIds.length > 0 ? `${def.name} · selección` : `${def.name} (copia)`;
  const [name, setName] = useState(defaultName);
  const [busy, setBusy] = useState(false);
  const [savedAs, setSavedAs] = useState<"component" | "template" | null>(null);

  if (!canEdit || def.elements.length === 0) return null;

  const save = async (target: "component" | "template") => {
    if (busy) return;
    setBusy(true);
    try {
      const thumbnail = target === "template" ? await captureBlockThumbnail(block.id) : undefined;
      const finalName = uniqueComponentName(site.components, name.trim() || defaultName);
      const component = buildPresetFromSelection({
        name: finalName,
        target,
        page,
        block,
        def,
        selectedIds,
        resolve: (v) => resolveValue(v, site.variables, { pageId: page.id, componentId: def.id }),
        thumbnail,
      });
      dispatch({ type: "component/save", component });
      setSavedAs(target);
      setTimeout(() => setSavedAs(null), 2200);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Collapsible title="Guardar como reutilizable" defaultOpen={false}>
      <div className="flex flex-col gap-2">
        <p className="text-[11px] text-ink-dim">
          {selectedIds.length > 0
            ? `Se guardarán ${selectedIds.length} ${selectedIds.length === 1 ? "elemento seleccionado" : "elementos seleccionados"}.`
            : "Se guardará la sección completa con sus estilos y textos actuales."}
        </p>

        <input
          type="text"
          aria-label="Nombre para guardar"
          placeholder="Nombre..."
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          className="h-8 w-full rounded-md border border-line bg-canvas px-2 text-xs text-ink outline-none focus:border-accent"
        />

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void save("component")}
            className="h-8 rounded-md border border-line bg-canvas px-2 text-[11px] font-medium text-ink hover:bg-hover disabled:opacity-50 cursor-pointer"
          >
            + Componente
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void save("template")}
            className="h-8 rounded-md bg-accent px-2 text-[11px] font-medium text-white hover:bg-accent/90 disabled:opacity-50 cursor-pointer"
          >
            {busy ? "Capturando…" : "+ Plantilla"}
          </button>
        </div>

        {savedAs && (
          <p role="status" className="text-[11px] font-medium text-emerald-400">
            {savedAs === "component"
              ? "Guardado en Agregar (Componentes)."
              : "Guardado en Plantillas → Secciones."}
          </p>
        )}
      </div>
    </Collapsible>
  );
}
