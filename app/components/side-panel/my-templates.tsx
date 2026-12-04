"use client";

import { useRef, useState } from "react";
import { hasPermission, useAuth } from "../auth/auth-context";
import { uploadMedia } from "../media/upload-media";
import { myTemplates } from "../site/my-templates";
import { useCurrentPage, useSite, useSiteDispatch } from "../site/site-context";
import type { ComponentDef } from "../site/types";
import { uniqueComponentName } from "../site/unique-component-name";
import { uniquePageName } from "../site/unique-page-name";

/** Qué dice cada lista según a qué se aplican las plantillas. */
const COPY = {
  section: { title: "Mis plantillas de sección", kind: "Plantilla de sección" },
  page: { title: "Mis plantillas de página", kind: "TypeScript y CSS de página" },
} as const;

const button = "rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50";

/** Las plantillas que la persona guardó desde el editor de código o desde el lienzo visual. */
export function MyTemplates({ target }: { target: "section" | "page" }) {
  const site = useSite();
  const page = useCurrentPage();
  const dispatch = useSiteDispatch();
  const { currentUser } = useAuth();
  const canEdit = hasPermission(currentUser, "editContent");
  const [done, setDone] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<ComponentDef | null>(null);

  const list = myTemplates(site.components, target);
  if (list.length === 0) return null;

  const finish = (id: string) => {
    setDone(id);
    setTimeout(() => setDone(null), 1800);
  };

  const addSection = (id: string) => {
    dispatch({ type: "block/add", id: crypto.randomUUID(), componentId: id, pageId: page.id });
    finish(id);
  };

  const applyHere = (id: string) => {
    dispatch({ type: "page/apply-code-template", pageId: page.id, componentId: id });
    finish(id);
  };

  const createPage = (id: string, name: string) => {
    const pageId = crypto.randomUUID();
    dispatch({ type: "page/create", id: pageId, name: uniquePageName(site.pages, name) });
    dispatch({ type: "page/apply-code-template", pageId, componentId: id });
    finish(id);
  };

  const startRename = (def: ComponentDef) => {
    setEditingId(def.id);
    setDraftName(def.name);
  };

  const commitRename = (def: ComponentDef) => {
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== def.name) {
      const nextName = uniqueComponentName(
        site.components.filter((c) => c.id !== def.id),
        trimmed,
      );
      dispatch({ type: "component/save", component: { ...def, name: nextName } });
    }
    setEditingId(null);
  };

  const pickImage = (def: ComponentDef) => {
    uploadTargetRef.current = def;
    setUploadError(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (file: File | undefined) => {
    const def = uploadTargetRef.current;
    uploadTargetRef.current = null;
    if (!file || !def) return;
    setUploadingId(def.id);
    setUploadError(null);
    try {
      const url = await uploadMedia(file);
      dispatch({ type: "component/save", component: { ...def, thumbnail: url } });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "No se pudo subir la imagen.");
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <section aria-label={COPY[target].title} className="flex flex-col gap-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        hidden
        aria-label="Subir miniatura de plantilla"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void handleFileChange(file);
        }}
      />

      <p className="text-[11px] font-semibold tracking-wider text-ink-dim uppercase">
        {COPY[target].title} ({list.length})
      </p>

      {uploadError && (
        <p role="alert" className="text-[11px] text-red-400">
          {uploadError}
        </p>
      )}

      {list.map((def) => {
        const isRenaming = editingId === def.id;
        const isUploading = uploadingId === def.id;

        return (
          <div key={def.id} className="flex flex-col gap-2 rounded-xl border border-line bg-canvas/40 p-3">
            <div className="relative overflow-hidden rounded-lg border border-line/50">
              {def.thumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={def.thumbnail} alt={`Imagen de ${def.name}`} className="h-32 w-full bg-white object-contain" />
              ) : (
                <div className="flex h-32 w-full items-center justify-center border border-dashed border-line text-[11px] text-ink-dim">
                  Sin imagen
                </div>
              )}
              {canEdit && (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => pickImage(def)}
                  className="absolute right-1.5 bottom-1.5 rounded-md border border-line bg-panel/90 px-2 py-1 text-[10px] font-medium text-ink shadow-xs hover:bg-hover disabled:opacity-50 cursor-pointer"
                >
                  {isUploading ? "Subiendo…" : def.thumbnail ? "Cambiar imagen" : "+ Agregar imagen"}
                </button>
              )}
            </div>

            <div className="flex items-start justify-between gap-2">
              {isRenaming ? (
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    aria-label="Nuevo nombre de la plantilla"
                    value={draftName}
                    maxLength={40}
                    onChange={(e) => setDraftName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitRename(def);
                      else if (e.key === "Escape") setEditingId(null);
                    }}
                    className="h-7 min-w-0 flex-1 rounded-md border border-accent bg-canvas px-2 text-xs text-ink outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => commitRename(def)}
                    className="h-7 rounded-md bg-accent px-2 text-[11px] font-medium text-white cursor-pointer"
                  >
                    OK
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="h-7 rounded-md px-1.5 text-[11px] text-ink-dim hover:bg-hover cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              ) : (
                <>
                  <h4 className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">{def.name}</h4>
                  <div className="flex shrink-0 items-center gap-1">
                    {canEdit && (
                      <button
                        type="button"
                        aria-label={`Editar nombre de ${def.name}`}
                        title="Editar nombre"
                        onClick={() => startRename(def)}
                        className="flex h-6 w-6 items-center justify-center rounded text-xs text-ink-dim hover:bg-hover hover:text-ink cursor-pointer"
                      >
                        ✎
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Eliminar ${def.name}`}
                      title="Eliminar plantilla"
                      onClick={() => dispatch({ type: "component/delete", id: def.id })}
                      className="flex h-6 w-6 items-center justify-center rounded text-ink-dim hover:bg-hover hover:text-red-400 cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                </>
              )}
            </div>

            <p className="text-xs text-ink-dim">{def.description || COPY[target].kind}</p>

            <div className="flex flex-wrap justify-end gap-2 border-t border-line/50 pt-2">
              {target === "section" ? (
                <button type="button" disabled={!canEdit} onClick={() => addSection(def.id)} className={`${button} bg-accent text-white`}>
                  {done === def.id ? "Agregado" : "+ Agregar a la página"}
                </button>
              ) : (
                <>
                  <button type="button" disabled={!canEdit} onClick={() => applyHere(def.id)} className={`${button} bg-hover text-ink`}>
                    Aplicar a esta página
                  </button>
                  <button type="button" disabled={!canEdit} onClick={() => createPage(def.id, def.name)} className={`${button} bg-accent text-white`}>
                    {done === def.id ? "Creada" : "Crear página"}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
