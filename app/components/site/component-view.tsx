import { useState, useEffect, useMemo, type CSSProperties, type DragEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { optimizedSrc } from "../media/optimize-src";
import { isBackdrop } from "../canvas-editing/backdrop";
import { EditingLayer } from "../canvas-editing/editing-layer";
import { ElementHandles } from "../canvas-editing/element-handles";
import { RadiusHandles } from "../canvas-editing/radius-handles";
import type { Behavior } from "../behaviors/types";
import { BindingBadge } from "../data-sources/binding-badge";
import { boundBoxStyle } from "../data-sources/bound-fields";
import { useBoundElement } from "../data-sources/use-bound-element";
import { useDataDrop } from "../data-sources/use-data-drop";
import type { DataRef } from "../data-sources/types";
import { useBehaviors } from "../behaviors/use-behaviors";
import { LinkHandle } from "../navigation/link-handle";
import { elementLabel, isCurrentPageLink, isLinkable, linkLabel, normalizeExternalUrl } from "../navigation/links";
import type { ElementRef, LinkTarget, NavMode, Point } from "../navigation/types";
import type { Device } from "../responsive/devices";
import { IconGlyph } from "../icons/icon-glyph";
import { ControlContent } from "../forms/control-content";
import { CodeButton } from "./code-button";
import { elementBaseCss } from "./element-style";
import { InlineTextEditor } from "./inline-text-editor";
import { targetKey } from "./custom-code";
import { useCurrentPage } from "./site-context";
import { SECTION_KEY, type CanvasElement, type ComponentDef, type ElementKind, type Page } from "./types";
import { uniqueElements } from "./unique-elements";
import type { BlockGestures } from "./use-block-gestures";
import type { HandleId } from "../canvas-editing/resize-handles";
import { LineShape, TriangleShape } from "./vector-shapes";
import { VideoContent } from "./video-content";
import { VisibilityEye } from "./visibility-eye";

/** El fondo de una tarjeta solo crece hacia la derecha y hacia abajo: su esquina de arriba es la de la tarjeta. */
const BACKDROP_HANDLES: HandleId[] = ["e", "s", "se"];

const JUSTIFY = { left: "flex-start", center: "center", right: "flex-end" } as const;

const decorationOf = (element: CanvasElement): string | undefined =>
  [element.underline && "underline", element.overline && "overline", element.strike && "line-through"]
    .filter(Boolean)
    .join(" ") || undefined;

/** El texto de un elemento: tal cual, o una línea por elemento de lista si es una lista. */
function ElementText({ element }: { element: CanvasElement }) {
  if (!element.list || element.list === "none") return <>{element.text}</>;

  const Tag = element.list === "ol" ? "ol" : "ul";
  return (
    <Tag className={`w-full pl-5 ${element.list === "ol" ? "list-decimal" : "list-disc"}`}>
      {element.text
        .split("\n")
        .filter(Boolean)
        .map((line, index) => (
          <li key={index}>{line}</li>
        ))}
    </Tag>
  );
}

/**
 * Con `inherit`, el contenido no pinta relleno, esquinas ni tipografía: los pone el contenedor del elemento
 * (ver `element-style.ts`), para que las clases y el CSS del usuario puedan cambiarlos.
 */
type Renderer = (element: CanvasElement, text: CSSProperties, inherit: boolean) => ReactNode;

function imageTransform(element: CanvasElement): string | undefined {
  const parts: string[] = [];
  if (element.imageZoom && element.imageZoom !== 1) {
    parts.push(`scale(${element.imageZoom})`);
  }
  if (element.flipH) {
    parts.push("scaleX(-1)");
  }
  if (element.flipV) {
    parts.push("scaleY(-1)");
  }
  return parts.length > 0 ? parts.join(" ") : undefined;
}

/** Un rectángulo o una elipse: la forma con su texto centrado; solo cambia el radio de las esquinas. */
const shape =
  (corner: (element: CanvasElement) => number | string): Renderer =>
  function renderShape(element, text, inherit) {
    const borderCss: CSSProperties =
      element.borderWidth && element.borderWidth > 0
        ? {
            borderWidth: `${element.borderWidth}px`,
            borderStyle: element.borderStyle || "solid",
            borderColor: element.borderColor || "#E2E8F0",
            boxSizing: "border-box",
          }
        : {};

    if (element.src) {
      return (
        <div
          className="flex h-full w-full items-center justify-center overflow-hidden"
          style={{
            ...text,
            ...(inherit
              ? { borderRadius: "inherit" }
              : { background: element.fill, borderRadius: corner(element), ...borderCss }),
          }}
        >
          <img
            src={optimizedSrc(element.src)}
            alt={element.alt ?? ""}
            draggable={false}
            className="h-full w-full"
            style={{
              borderRadius: inherit ? "inherit" : corner(element),
              objectFit: element.fit ?? "cover",
              objectPosition: element.objectPosition ?? "center center",
              transform: imageTransform(element),
            }}
          />
        </div>
      );
    }
    return (
      <div
        className="flex h-full w-full items-center overflow-hidden px-2"
        style={{
          ...text,
          ...(inherit
            ? { borderRadius: "inherit" }
            : { background: element.fill, borderRadius: corner(element), ...borderCss }),
          justifyContent: JUSTIFY[element.align],
        }}
      >
        <ElementText element={element} />
      </div>
    );
  };

/** Cómo se dibuja cada tipo de elemento. Un tipo nuevo es una entrada nueva. */
const RENDERERS: Record<ElementKind, Renderer> = {
  rect: shape((element) => element.radius),
  ellipse: shape(() => "50%"),
  triangle: (element, _text, inherit) => <TriangleShape element={element} inherit={inherit} />,
  line: (element, _text, inherit) => <LineShape element={element} inherit={inherit} />,

  text: (element, text, inherit) => (
    <div
      className="h-full w-full overflow-hidden leading-tight whitespace-pre-wrap"
      style={{
        ...text,
        textAlign: element.align,
        ...(inherit ? { borderRadius: "inherit" } : { background: element.fill, borderRadius: element.radius }),
      }}
    >
      <ElementText element={element} />
    </div>
  ),

  icon: (element, text) => (
    <div className="flex h-full w-full items-center justify-center" style={text}>
      <IconGlyph name={element.icon ?? "star"} size={element.fontSize} strokeWidth={element.strokeWidth} />
    </div>
  ),

  video: (element, _text, inherit) => <VideoContent element={element} radius={inherit ? "inherit" : element.radius} />,

  image: (element, _text, inherit) =>
    element.src ? (
      // <img> en lugar de next/image: las URLs vienen de dominios arbitrarios.
      // eslint-disable-next-line @next/next/no-img-element
      <div className="h-full w-full overflow-hidden" style={{ borderRadius: inherit ? "inherit" : element.radius }}>
        <img
          src={optimizedSrc(element.src)}
          alt={element.alt ?? ""}
          draggable={false}
          loading={element.eager ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={element.eager ? "high" : undefined}
          className="h-full w-full"
          style={{
            borderRadius: inherit ? "inherit" : element.radius,
            objectFit: element.fit ?? "cover",
            objectPosition: element.objectPosition ?? "center center",
            transform: imageTransform(element),
          }}
        />
      </div>
    ) : (
      <div
        className="flex h-full w-full min-h-[120px] min-w-full items-center justify-center border border-dashed border-slate-400 bg-slate-200 p-2 text-center text-xs text-slate-500"
        style={{ borderRadius: inherit ? "inherit" : element.radius }}
      >
        Haz clic o suelta una imagen
      </div>
    ),
};

/** Dibuja un elemento llenando el espacio de su contenedor (el contenedor lo posiciona). */
export function ElementContent({
  element,
  inherit = false,
  live = false,
  hasClick = false,
}: {
  element: CanvasElement;
  inherit?: boolean;
  /** Al probar el sitio: los campos y botones responden. */
  live?: boolean;
  hasClick?: boolean;
}) {
  if (element.control) return <ControlContent element={element} live={live} hasClick={hasClick} />;

  const text: CSSProperties = inherit
    ? {}
    : {
        fontFamily: element.fontFamily || undefined,
        color: element.color,
        fontSize: element.fontSize,
        fontWeight: element.bold ? 700 : 400,
        fontStyle: element.italic ? "italic" : undefined,
        textDecoration: decorationOf(element),
      };

  return RENDERERS[element.kind](element, text, inherit);
}

/** Cómo se comportan los elementos con enlace según el modo de trabajo. */
export interface ElementInteraction {
  mode: NavMode;
  componentId: string;
  blockId: string;
  links: Record<string, LinkTarget>;
  pages: Page[];
  /** Interacciones de todo el bloque; cada elemento usa las suyas (`scope` = su id). */
  behaviors: Behavior[];
  /** Clases de Tailwind propias por elemento (y por la sección, con `SECTION_KEY`). */
  classes: Record<string, string>;
  /** Al editar: empieza a mover el bloque entero por la página (ver `placement/use-placement-drag`). */
  onMoveBlock?: (e: PointerEvent<HTMLElement>) => void;
  /** Al editar: mover, redimensionar y acoplar los elementos con el ratón. Sin él (sección en flujo), no se pueden. */
  gestures?: BlockGestures;
  /** Los gestos de la sección aunque sus elementos no se muevan: así una sección en flujo sí tiene sus manijas. */
  sectionGestures?: BlockGestures;
  /** El ancho lo decide la página (flujo o barra a todo el ancho): sus manijas laterales no se dibujan. */
  widthLocked?: boolean;
  /** La sección usa `display: flex` o `grid`: sus elementos se acomodan solos. */
  flow: boolean;
  /** Dispositivo activo en el visor (escritorio, tablet, móvil). */
  device?: Device;
  /** Encabezado o pie de página que ocupa todo el ancho de la página. */
  isHeaderOrFooter?: boolean;
  selectedElementId: string | null;
  /** Elementos sumados a la selección con Ctrl/⌘-clic. */
  alsoSelectedIds?: string[];
  onFollow: (link: LinkTarget, elementId: string) => void;
  /** Al editar: ocultar o volver a mostrar un elemento. */
  onToggleHidden: (elementId: string, hidden: boolean) => void;
  /** Al editar: abrir el menú de formato de un elemento. */
  onContextMenu: (elementId: string, point: Point) => void;
  /** Al editar: seleccionar un elemento para personalizarlo. */
  onSelect: (elementId: string, add?: boolean) => void;
  /** Al editar: guardar el texto escrito sobre el lienzo en un elemento de texto. */
  onEditText?: (elementId: string, text: string) => void;
  /** Datos de una API por id de elemento, y la lista que repite la sección (si la repite). */
  bindings?: Record<string, DataRef>;
  repeat?: DataRef;
  /** Al editar: soltar el enlace de un elemento con una API. */
  onBind: (elementId: string, ref: DataRef | null) => void;
  /** Al editar: se soltó una clave de una API sobre un elemento (o sobre la sección, con `elementId` null). */
  onDropData: (ref: DataRef, elementId: string | null) => void;
  /** Al editar: abrir el código de un elemento en el editor. */
  onOpenCode: (elementId: string) => void;
  /** Al editar: reordena una tarjeta/elemento dentro de una sección en flujo (flex/grid). */
  onReorderFlow?: (elementId: string, direction: -1 | 1) => void;
  /** Al editar: duplica la tarjeta seleccionada dentro del contenedor en flujo. */
  onDuplicateCard?: (elementId: string) => void;
  /** Al editar: agrega una nueva tarjeta al contenedor en flujo. */
  onAddCard?: () => void;
  /** Al editar: elimina la tarjeta seleccionada del contenedor en flujo. */
  onDeleteCard?: (elementId: string) => void;
  /** Al editar: etiqueta personalizada para agregar un elemento al contenedor (ej: "Tarjeta" o "Botón"). */
  addCardLabel?: string;
  /** Al editar: reordena elementos hijos mediante drag-and-drop dentro del contenedor en flujo. */
  onReorderElement?: (sourceId: string, targetId: string, position: "before" | "after") => void;
  /** Al editar: actualiza propiedades de un elemento específico (ej: src al soltar una imagen). */
  onUpdateElement?: (elementId: string, patch: Partial<CanvasElement>) => void;
  /** Algo que se dibuja encima de la sección (el botón de un menú, el título de un acordeón). */
  overlay?: ReactNode;
}

function PositionedElement({
  element,
  interaction,
  nested,
}: {
  element: CanvasElement;
  interaction: ElementInteraction | undefined;
  /** Lo acoplado a este elemento, dibujado dentro de él (en una sección en flujo, la tarjeta se mueve entera). */
  nested?: ReactNode;
}) {
  const mine = (interaction?.behaviors ?? []).filter((b) => b.scope === element.id);
  const binding = interaction?.bindings?.[element.id];
  const shown = useBoundElement(element, binding, interaction?.repeat);
  const drop = useDataDrop((data) => interaction?.onDropData(data, element.id), interaction?.mode === "edit");
  const { ref, props: behaviorProps } = useBehaviors(interaction?.blockId ?? "", mine, interaction?.mode === "preview");
  // Un texto recién dibujado nace vacío y seleccionado: se empieza a escribir sin pulsar nada más.
  const [writing, setWriting] = useState(
    element.kind === "text" && element.text === "" && interaction?.selectedElementId === element.id,
  );
  // Indicador de "soltar antes/después" al reordenar en flujo. Va aquí arriba porque este componente
  // tiene returns tempranos (oculto, probar, editar) y los hooks no pueden quedar detrás de ellos.
  const [dropIndicator, setDropIndicator] = useState<"before" | "after" | null>(null);
  const [mediaOver, setMediaOver] = useState(false);
  const currentPage = useCurrentPage();
  // El «enlace activo» solo marca textos sueltos del menú: un botón (con relleno) conserva su color.
  const hasFill = !!element.fill && element.fill !== "transparent" && element.fill !== "none";
  const activeLink = !hasFill && isCurrentPageLink(interaction?.links[element.id], currentPage?.id);

  const box: CSSProperties = { left: element.x, top: element.y, width: shown.width, height: shown.height };
  // Un dato que cambia el ancho, el alto o el color se pinta en el contenedor (ahí está el CSS base).
  const boundStyle = boundBoxStyle(element, shown);
  // Un dato enlazado como «Enlace» manda sobre el enlace fijo del elemento.
  const dynamicUrl = shown.href ? normalizeExternalUrl(shown.href) : null;
  const link = dynamicUrl ? ({ kind: "external", url: dynamicUrl, newTab: true } as const) : interaction?.links[element.id];
  const custom = interaction?.classes[element.id] ?? "";
  const target = interaction ? targetKey(interaction.blockId, element.id) : undefined;

  // Oculto: no se ve. Al editar queda un ojo en su lugar para volver a mostrarlo.
  if (element.hidden) {
    if (interaction?.mode !== "edit") return null;
    return (
      <VisibilityEye
        hidden
        label={elementLabel(element)}
        onToggle={() => interaction.onToggleHidden(element.id, false)}
        className="absolute flex"
        style={{ left: element.x, top: element.y }}
      />
    );
  }

  // Probar: enlaces e interacciones (clic, cursor encima, al cargar…) como las vería un visitante.
  if (interaction?.mode === "preview") {
    const destination = link ? linkLabel(link, interaction.pages) : undefined;
    const isSearchTrigger =
      element.control?.name === "search-trigger" ||
      element.id.toLowerCase().includes("search") ||
      element.text?.trim() === "⌕" ||
      (element.text && element.text.toLowerCase().includes("buscar") && (element.role === "button" || link === undefined));

    const follow = () => {
      if (isSearchTrigger) {
        const root = ref.current?.closest("[data-block-id]") || ref.current?.closest("form") || document;
        const searchInput = root?.querySelector<HTMLInputElement>("input[type='search'], input[name='search-query']");
        const isGeneric = (element.text || "").toLowerCase().includes("buscar") || element.text?.trim() === "⌕";
        const query = (!isGeneric && element.text && element.text.trim().length > 0)
          ? element.text.trim()
          : (searchInput?.value ?? "");
        if (!isGeneric && searchInput && element.text) {
          searchInput.value = element.text.trim();
        }
        window.dispatchEvent(new CustomEvent("cms:open-search", { detail: { query } }));
        return;
      }
      if (link) interaction.onFollow(link, element.id);
      behaviorProps.onClick?.();
    };
    const interactive = isSearchTrigger || link !== undefined || behaviorProps.onClick !== undefined;

    const isFlow = Boolean(interaction?.flow);
    const isTopChild = !element.parentId;
    const isBackdropEl = Boolean(
      (interaction?.gestures && isBackdrop(element, interaction.gestures.size)) ||
      ((element.kind === "rect" || element.kind === "image") && !element.parentId && (
        (element.role as string) === "background" ||
        (element.role as string) === "banner" ||
        element.id.endsWith("-bg") ||
        element.id === "banner-image" ||
        element.id === "image-content" ||
        (element.x === 0 && element.y === 0 && element.width >= 600 && element.height >= 200)
      ))
    );

    return (
      <div
        ref={ref}
        data-target={target}
        data-el={element.id}
        data-kind={element.kind}
        {...(isBackdropEl ? { "data-backdrop": "" } : {})}
        {...(interactive ? { "data-interactive": "" } : {})}
        {...behaviorProps}
        {...(link
          ? {
              role: "link",
              tabIndex: 0,
              title: destination,
              "aria-label": `${elementLabel(element)}, ${destination}`,
              onKeyDown: (e: KeyboardEvent) => e.key === "Enter" && follow(),
            }
          : {})}
        {...(activeLink ? { "aria-current": "page", "data-active": "" } : {})}
        onClick={interactive ? follow : undefined}
        style={{
          ...boundStyle,
          ...(isBackdropEl
            ? {
                position: "absolute",
                left: 0,
                top: 0,
                width: "100%",
                height: "100%",
              }
            : !isFlow
              ? {
                  position: "absolute",
                  left: element.x,
                  top: element.y,
                  width: shown.width,
                  height: shown.height,
                }
            : isTopChild
              ? {
                  flex: (interaction?.classes[SECTION_KEY] || "").includes("flex-row") ? "1 1 240px" : undefined,
                  minWidth: (interaction?.classes[SECTION_KEY] || "").includes("flex-row") ? 200 : 0,
                  maxWidth: "100%",
                  width: (interaction?.classes[SECTION_KEY] || "").includes("flex-row") ? undefined : "100%",
                }
              : {
                  width: "100%",
                  minWidth: 0,
                  maxWidth: "100%",
                  ...(element.kind === "image" ? { minHeight: element.height > 0 ? element.height : 120, width: "100%" } : {}),
                }),
          ...(activeLink
            ? {
                // En el encabezado el fondo ya es el color primario: la opción activa va en blanco y subrayada.
                color: interaction?.isHeaderOrFooter ? "#FFFFFF" : "var(--color-primario, #00A7D6)",
                fontWeight: 700,
                textDecoration: "underline",
                textDecorationThickness: 2,
                textUnderlineOffset: 4,
              }
            : {}),
        }}
        className={`${interactive ? "cursor-pointer" : ""} ${
          link ? "transition-opacity hover:opacity-75 focus-visible:outline-2 focus-visible:outline-sky-500" : ""
        } ${custom}`}
      >
        <ElementContent element={shown} inherit={interaction !== undefined} live hasClick={behaviorProps.onClick !== undefined} />
        {nested}
      </div>
    );
  }

  // Editar: ojo, ícono de enlace, selección con clic y formato con clic derecho.
  if (interaction?.mode === "edit") {
    const ref: ElementRef = { componentId: interaction.componentId, elementId: element.id };
    const selected = interaction.selectedElementId === element.id;
    const alsoSelected = interaction.alsoSelectedIds?.includes(element.id);
    const { gestures } = interaction;
    const isFlow = Boolean(interaction.flow);
    const isTopChild = !element.parentId;
    const isBackdropEl = Boolean(
      (gestures && isBackdrop(element, gestures.size)) ||
      ((element.kind === "rect" || element.kind === "image") && !element.parentId && (
        (element.role as string) === "background" ||
        (element.role as string) === "banner" ||
        element.id.endsWith("-bg") ||
        element.id === "banner-image" ||
        element.id === "image-content" ||
        (element.x === 0 && element.y === 0 && element.width >= 600 && element.height >= 200)
      ))
    );
    const canReorder = isFlow && isTopChild && !isBackdropEl && Boolean(interaction.onReorderElement);

    const carriesMediaDrag = (e: DragEvent) => {
      if (!e.dataTransfer) return false;
      const types = Array.from(e.dataTransfer.types);
      return (
        types.includes("application/x-cms-media") ||
        types.includes("text/uri-list") ||
        types.includes("Files")
      );
    };

    return (
      <div
        data-target={target}
        data-el={element.id}
        data-kind={element.kind}
        draggable={canReorder}
        onDragStart={canReorder ? (e) => {
          e.dataTransfer.setData("application/x-flow-element-id", element.id);
          e.dataTransfer.effectAllowed = "move";
        } : undefined}
        {...drop.handlers}
        onDragOver={(e) => {
          if (carriesMediaDrag(e)) {
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "copy";
            if (!mediaOver) setMediaOver(true);
            return;
          }
          if (canReorder && e.dataTransfer.types.includes("application/x-flow-element-id")) {
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "move";
            const rect = e.currentTarget.getBoundingClientRect();
            const sectionClass = interaction.classes[SECTION_KEY] || "";
            const isCol = sectionClass.includes("flex-col");
            const ratio = isCol ? (e.clientY - rect.top) / rect.height : (e.clientX - rect.left) / rect.width;
            setDropIndicator(ratio < 0.5 ? "before" : "after");
            return;
          }
          drop.handlers.onDragOver?.(e);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setMediaOver(false);
            setDropIndicator(null);
          }
          drop.handlers.onDragLeave?.();
        }}
        onDrop={async (e) => {
          setMediaOver(false);
          setDropIndicator(null);

          if (carriesMediaDrag(e)) {
            e.preventDefault();
            e.stopPropagation();

            const mediaUri =
              e.dataTransfer.getData("application/x-cms-media") ||
              e.dataTransfer.getData("text/uri-list") ||
              e.dataTransfer.getData("text/plain");

            if (
              mediaUri &&
              (mediaUri.startsWith("http://") ||
                mediaUri.startsWith("https://") ||
                mediaUri.startsWith("/") ||
                mediaUri.startsWith("data:"))
            ) {
              interaction.onUpdateElement?.(element.id, {
                src: mediaUri.trim(),
                ...(element.kind === "rect" || element.kind === "ellipse" ? { role: "image" } : {}),
              });
              interaction.onSelect(element.id, false);
              return;
            }

            const file = e.dataTransfer.files?.[0];
            if (file) {
              try {
                const { uploadMedia } = await import("../media/upload-media");
                const uploadedUrl = await uploadMedia(file);
                interaction.onUpdateElement?.(element.id, {
                  src: uploadedUrl,
                  ...(element.kind === "rect" || element.kind === "ellipse" ? { role: "image" } : {}),
                });
                interaction.onSelect(element.id, false);
              } catch {
                const reader = new FileReader();
                reader.onload = () => {
                  const dataUrl = String(reader.result);
                  interaction.onUpdateElement?.(element.id, {
                    src: dataUrl,
                    ...(element.kind === "rect" || element.kind === "ellipse" ? { role: "image" } : {}),
                  });
                  interaction.onSelect(element.id, false);
                };
                reader.readAsDataURL(file);
              }
              return;
            }
          }

          if (canReorder) {
            const sourceId = e.dataTransfer.getData("application/x-flow-element-id");
            if (sourceId && sourceId !== element.id) {
              e.preventDefault();
              e.stopPropagation();
              interaction.onReorderElement?.(sourceId, element.id, dropIndicator ?? "after");
              return;
            }
          }

          drop.handlers.onDrop?.(e);
        }}
        {...(isBackdropEl ? { "data-backdrop": "" } : {})}
        style={{
          ...boundStyle,
          ...(element.fill && element.fill !== "transparent" ? { background: element.fill } : {}),
          ...(isBackdropEl
            ? {
                position: "absolute",
                left: 0,
                top: 0,
                width: "100%",
                height: "100%",
              }
            : !isFlow
              ? {
                  position: "absolute",
                  left: element.x,
                  top: element.y,
                  width: shown.width,
                  height: shown.height,
                }
            : isTopChild
              ? {
                  flex: (interaction?.classes[SECTION_KEY] || "").includes("flex-col") ? "none" : "1 1 240px",
                  minWidth: (interaction?.classes[SECTION_KEY] || "").includes("flex-col") ? 0 : 200,
                  maxWidth: "100%",
                  width: (interaction?.classes[SECTION_KEY] || "").includes("flex-col") ? "100%" : undefined,
                }
              : {
                  width: "100%",
                  minWidth: 0,
                  maxWidth: "100%",
                  ...(element.kind === "image" ? { minHeight: element.height > 0 ? element.height : 120, width: "100%" } : {}),
                }),
        }}
        className={`group/element [&_iframe]:pointer-events-none [&_video]:pointer-events-none ${custom} ${
          canReorder ? "cursor-grab active:cursor-grabbing" : gestures && !isFlow ? "cursor-move touch-none select-none" : ""
        }`}
        onPointerDown={(e) => {
          // Los botones del elemento (ojo, enlace, código) siguen siendo botones.
          if ((e.target as Element).closest("button")) return;
          // Si se pulsa Shift/Ctrl/Cmd, no iniciar arrastre para permitir selección múltiple sin reiniciar la selección
          if (e.shiftKey || e.ctrlKey || e.metaKey) return;
          // El fondo de una tarjeta (una pieza que ocupa toda la sección) arrastra el bloque entero.
          if (isBackdropEl) return interaction.onMoveBlock?.(e);
          // Si el contenedor está en flujo (flex/grid), NO se mueve libremente por coordenadas absolutas x/y
          if (!isFlow) {
            gestures?.startDrag(e, element);
          }
        }}
        onClick={(e) => {
          e.stopPropagation(); // el bloque no se vuelve a seleccionar encima del elemento
          interaction.onSelect(element.id, e.shiftKey || e.ctrlKey || e.metaKey);
        }}
        onDoubleClick={() => element.kind === "text" && interaction.onEditText && setWriting(true)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation(); // el menú del bloque no se abre encima
          interaction.onContextMenu(element.id, { x: e.clientX, y: e.clientY });
        }}
      >
        {writing && interaction.onEditText ? (
          <InlineTextEditor
            element={element}
            onCommit={(text) => interaction.onEditText?.(element.id, text)}
            onClose={() => setWriting(false)}
          />
        ) : (
          <ElementContent element={shown} inherit={interaction !== undefined} />
        )}
        {nested}
        {/* La selección va en una capa aparte para no chocar con el contorno o la sombra que ponga el usuario. */}
        {selected && <span aria-hidden className="pointer-events-none absolute -inset-1 rounded border-2 border-sky-500" />}
        {binding && (
          <BindingBadge
            label={elementLabel(element)}
            reference={binding}
            onClear={() => interaction.onBind(element.id, null)}
            className="absolute -top-2 left-1 z-10"
          />
        )}
        {drop.over && <span aria-hidden className="pointer-events-none absolute -inset-1 rounded border-2 border-emerald-500 bg-emerald-500/10" />}
        {mediaOver && (
          <span
            aria-hidden
            className="pointer-events-none absolute -inset-1 z-40 flex items-center justify-center rounded-lg border-2 border-dashed border-accent bg-accent/25 text-center shadow-md backdrop-blur-xs animate-pulse"
          >
            <span className="rounded bg-accent px-2 py-0.5 text-[10px] font-bold text-white shadow">
              Soltar imagen en este recuadro
            </span>
          </span>
        )}
        {alsoSelected && <span aria-hidden className="pointer-events-none absolute -inset-1 rounded border-2 border-dashed border-sky-500" />}
        {dropIndicator && (
          <span
            aria-hidden
            className={`pointer-events-none absolute z-30 rounded-full bg-accent shadow-md ring-2 ring-accent/40 ${
              (interaction.classes[SECTION_KEY] || "").includes("flex-col")
                ? dropIndicator === "before"
                  ? "-top-1.5 left-0 right-0 h-1.5"
                  : "-bottom-1.5 left-0 right-0 h-1.5"
                : dropIndicator === "before"
                  ? "-left-1.5 top-0 bottom-0 w-1.5"
                  : "-right-1.5 top-0 bottom-0 w-1.5"
            }`}
          />
        )}
        {/* En cabeceras y pies de página no saturar con ojos ni cadenas de enlace salvo que el elemento esté seleccionado */}
        {(!interaction.isHeaderOrFooter || selected) && (
          <VisibilityEye
            hidden={false}
            label={elementLabel(element)}
            onToggle={() => interaction.onToggleHidden(element.id, true)}
            className="absolute -top-2 -left-2 hidden group-hover/element:flex focus:flex"
          />
        )}
        {/* Enlace y código comparten una sola barrita: antes los dos se clavaban en la misma esquina y se tapaban. */}
        {((isLinkable(element) && (!interaction.isHeaderOrFooter || selected)) || selected) && (
          <div
            className="absolute -top-3 -right-3 z-20 flex items-center gap-1.5"
            onPointerDown={(e) => e.stopPropagation()}
          >
            {isLinkable(element) && (!interaction.isHeaderOrFooter || selected) && (
              <LinkHandle element={ref} link={link} label={elementLabel(element)} className="" />
            )}
            {selected && (
              <CodeButton
                label="Abrir el código del elemento en el editor"
                onOpen={() => interaction.onOpenCode(element.id)}
                className=""
              />
            )}
          </div>
        )}
        {selected && gestures && (
          <ElementHandles
            onStart={(e, handle) => gestures.startDrag(e, element, handle)}
            only={gestures.backdropId === element.id ? BACKDROP_HANDLES : undefined}
          />
        )}
        {selected && gestures && element.kind === "rect" && (
          <RadiusHandles radius={element.radius} size={{ width: element.width, height: element.height }} onChange={(radius) => gestures.setRadius(element.id, radius)} />
        )}
        {selected && (interaction.flow || interaction.onDuplicateCard) && !interaction.isHeaderOrFooter && (
          <div className="absolute -top-9 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-md border border-line bg-canvas/95 px-1.5 py-0.5 shadow-lg backdrop-blur-xs">
            {interaction.onReorderFlow && interaction.flow && (
              <>
                <button
                  type="button"
                  title={(interaction.classes[SECTION_KEY] || "").includes("flex-col") || Boolean(element.parentId) ? "Subir (mover antes)" : "Mover antes"}
                  aria-label="Mover antes en el contenedor"
                  onClick={(e) => {
                    e.stopPropagation();
                    interaction.onReorderFlow?.(element.id, -1);
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded text-xs font-bold text-ink hover:bg-hover active:scale-95 cursor-pointer"
                >
                  {(interaction.classes[SECTION_KEY] || "").includes("flex-col") || Boolean(element.parentId) ? "↑" : "←"}
                </button>
                <button
                  type="button"
                  title={(interaction.classes[SECTION_KEY] || "").includes("flex-col") || Boolean(element.parentId) ? "Bajar (mover después)" : "Mover después"}
                  aria-label="Mover después en el contenedor"
                  onClick={(e) => {
                    e.stopPropagation();
                    interaction.onReorderFlow?.(element.id, 1);
                  }}
                  className="flex h-5 w-5 items-center justify-center rounded text-xs font-bold text-ink hover:bg-hover active:scale-95 cursor-pointer"
                >
                  {(interaction.classes[SECTION_KEY] || "").includes("flex-col") || Boolean(element.parentId) ? "↓" : "→"}
                </button>
                <span className="h-3 w-px bg-line" />
              </>
            )}
            {interaction.onDuplicateCard && (
              <button
                type="button"
                title="Duplicar esta tarjeta dentro del contenedor"
                aria-label="Duplicar esta tarjeta"
                onClick={(e) => {
                  e.stopPropagation();
                  interaction.onDuplicateCard?.(element.id);
                }}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-accent hover:bg-accent/15 active:scale-95 cursor-pointer"
              >
                <span>⎘</span> Duplicar
              </button>
            )}
            {interaction.onAddCard && (
              <button
                type="button"
                title={`Agregar ${interaction.addCardLabel ? interaction.addCardLabel.toLowerCase() : "tarjeta"} al contenedor`}
                aria-label={`Agregar ${interaction.addCardLabel ? interaction.addCardLabel.toLowerCase() : "tarjeta"} al contenedor`}
                onClick={(e) => {
                  e.stopPropagation();
                  interaction.onAddCard?.();
                }}
                className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-emerald-600 hover:bg-emerald-500/15 active:scale-95 cursor-pointer"
              >
                <span>+</span> {interaction.addCardLabel ?? "Tarjeta"}
              </button>
            )}
            {interaction.onDeleteCard && (
              <button
                type="button"
                title="Eliminar esta tarjeta del contenedor"
                aria-label="Eliminar esta tarjeta"
                onClick={(e) => {
                  e.stopPropagation();
                  interaction.onDeleteCard?.(element.id);
                }}
                className="flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold text-red-500 hover:bg-red-500/15 active:scale-95 cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="absolute" style={box}>
      <ElementContent element={shown} inherit={interaction !== undefined} />
      {nested}
    </div>
  );
}

/** Una pieza y lo que lleva acoplado dentro (de forma recursiva). */
interface Card {
  element: CanvasElement;
  children: Card[];
}

/**
 * Las piezas de la sección. En flujo (flex, grid, carrusel), lo acoplado a un elemento va dentro de él: la tarjeta
 * es una sola pieza que se acomoda y se desliza entera. Fuera de flujo todo va suelto, cada uno en su posición.
 */
function cardsOf(elements: CanvasElement[], flow: boolean, def?: ComponentDef): Card[] {
  if (!flow) return elements.map((element) => ({ element, children: [] }));
  const ids = new Set(elements.map((e) => e.id));

  // Si ya existen relaciones parentId explícitas
  const hasParents = elements.some((e) => e.parentId !== undefined && ids.has(e.parentId));
  if (hasParents) {
    const build = (element: CanvasElement): Card => ({
      element,
      children: elements.filter((e) => e.parentId === element.id).map(build),
    });
    return elements.filter((e) => e.parentId === undefined || !ids.has(e.parentId)).map(build);
  }

  // Agrupamiento geométrico inteligente: si hay tarjetas rectangulares y elementos dentro
  const isBackdropEl = (e: CanvasElement) =>
    e.kind === "rect" &&
    ((e.role as string) === "background" ||
      e.id.endsWith("-bg") ||
      (def && e.x === 0 && e.y === 0 && e.width >= def.width * 0.85 && e.height >= def.height * 0.85));

  const cardContainers = elements.filter(
    (e) => !isBackdropEl(e) && e.kind === "rect" && e.width >= 80 && e.height >= 50 && (def ? e.width < def.width * 0.85 : true)
  );

  if (cardContainers.length > 0) {
    const claimedChildIds = new Set<string>();
    const cardChildrenMap = new Map<string, CanvasElement[]>();

    for (const card of cardContainers) {
      const kids = elements.filter((e) => {
        if (e.id === card.id || isBackdropEl(e) || cardContainers.some((c) => c.id === e.id)) return false;
        const cx = e.x + e.width / 2;
        const cy = e.y + e.height / 2;
        return (
          cx >= card.x - 4 &&
          cx <= card.x + card.width + 4 &&
          cy >= card.y - 4 &&
          cy <= card.y + card.height + 4
        );
      });
      if (kids.length > 0) {
        cardChildrenMap.set(card.id, kids);
        kids.forEach((k) => claimedChildIds.add(k.id));
      }
    }

    if (claimedChildIds.size > 0) {
      return elements
        .filter((e) => !claimedChildIds.has(e.id))
        .map((element) => {
          const kids = cardChildrenMap.get(element.id) ?? [];
          return {
            element,
            children: kids.map((k) => ({ element: k, children: [] })),
          };
        });
    }
  }

  const build = (element: CanvasElement): Card => ({
    element,
    children: elements.filter((e) => e.parentId === element.id).map(build),
  });
  return elements.filter((e) => e.parentId === undefined || !ids.has(e.parentId)).map(build);
}

const renderCard = (card: Card, interaction: ElementInteraction | undefined): ReactNode => (
  <PositionedElement
    key={card.element.id}
    element={card.element}
    interaction={interaction}
    nested={card.children.length > 0 ? card.children.map((child) => renderCard(child, interaction)) : undefined}
  />
);

/** Un componente completo, a su tamaño natural. */
export function ComponentView({
  def,
  interaction,
}: {
  def: ComponentDef;
  interaction?: ElementInteraction;
}) {
  // En una sección en flujo no se mueven elementos, pero su lienzo sí tiene manijas: los gestos de sección bastan.
  const layer = interaction?.gestures ?? interaction?.sectionGestures;

  const hasOptionElements = useMemo(() => {
    return def.elements.some((e) => /-opt\d+-/.test(e.id));
  }, [def.elements]);

  const initialOptionKey = useMemo(() => {
    for (const el of def.elements) {
      const match = el.id.match(/-opt(\d+)-/);
      if (match) return `opt${match[1]}`;
    }
    return "opt1";
  }, [def.elements]);

  const [activeOptionKey, setActiveOptionKey] = useState<string>(initialOptionKey);

  useEffect(() => {
    setActiveOptionKey((prev) => {
      const exists = def.elements.some((el) => el.id.includes(`-${prev}-`));
      return exists ? prev : initialOptionKey;
    });
  }, [def.elements, initialOptionKey]);

  // Si se selecciona un elemento de una opción en el lienzo, cambiar a esa opción
  useEffect(() => {
    if (!hasOptionElements || !interaction?.selectedElementId) return;
    const match = interaction.selectedElementId.match(/-opt(\d+)-/);
    if (match) {
      setActiveOptionKey(`opt${match[1]}`);
    }
  }, [hasOptionElements, interaction?.selectedElementId]);

  // Escuchar cuando el usuario cambia de opción desde el radio del lienzo o el inspector
  useEffect(() => {
    if (!hasOptionElements) return;
    const handleOptionSelected = (e: Event) => {
      const detail = (e as CustomEvent<{
        elementId?: string;
        blockId?: string;
        componentId?: string;
        optionKey?: string;
      }>).detail;
      // Si el evento trae blockId o componentId, solo procesar si corresponde a esta sección
      if (detail?.blockId && interaction?.blockId && detail.blockId !== interaction.blockId) return;
      if (detail?.componentId && detail.componentId !== def.id) return;
      if (detail?.optionKey) {
        setActiveOptionKey(detail.optionKey);
      }
    };
    window.addEventListener("cms:option-selected", handleOptionSelected);
    return () => window.removeEventListener("cms:option-selected", handleOptionSelected);
  }, [hasOptionElements, interaction?.blockId, def.id]);

  // Filtrar elementos para renderizar de forma ligera y reactiva solo las tarjetas de la opción activa.
  // También se deduplica: los ids repetidos llegaron a guardarse al mover tarjetas a una opción que ya tenía ese tag.
  const visibleElements = useMemo(() => {
    const filtered = hasOptionElements
      ? def.elements.filter((el) => {
          const match = el.id.match(/-opt(\d+)-/);
          if (!match) return true;
          return `opt${match[1]}` === activeOptionKey;
        })
      : def.elements;
    return uniqueElements(filtered);
  }, [def.elements, hasOptionElements, activeOptionKey]);

  const viewDef = useMemo(() => {
    if (!hasOptionElements) return def;
    return { ...def, elements: visibleElements };
  }, [def, hasOptionElements, visibleElements]);

  const isFullWidthDef =
    !interaction ||
    interaction.flow ||
    interaction.isHeaderOrFooter ||
    def.category === "sections" ||
    def.category === "hero" ||
    def.category === "navigation" ||
    def.width >= 768;

  return (
    <div
      ref={interaction?.gestures?.canvasRef}
      onPointerMove={interaction?.gestures?.onPointerMove}
      onPointerUp={interaction?.gestures?.endDrag}
      onPointerCancel={interaction?.gestures?.endDrag}
      {...(hasOptionElements ? { "data-active-option": activeOptionKey } : {})}
      {...(interaction ? { "data-canvas": "", "data-target": targetKey(interaction.blockId, SECTION_KEY) } : {})}
      className={`${isFullWidthDef ? "w-full" : "w-fit mx-auto max-w-full"} relative ${interaction ? "" : "shrink-0"} ${interaction?.classes[SECTION_KEY] ?? ""}`}
      style={{
        ...(interaction ? (isFullWidthDef ? {} : { width: def.width, maxWidth: "100%" }) : { width: def.width }),
        minHeight: def.height > 0 ? def.height : undefined,
      }}
    >
      {/* En la página, la posición, el tamaño y los estilos base van en CSS (capa de menor prioridad); en miniaturas, en línea. */}
      {interaction && (
        <style>
          {elementBaseCss(
            interaction.blockId,
            viewDef,
            interaction.flow,
            interaction.device,
            interaction.classes[SECTION_KEY],
            interaction.isHeaderOrFooter,
          )}
        </style>
      )}
      {cardsOf(visibleElements, interaction?.flow ?? false, viewDef).map((card) => renderCard(card, interaction))}
      {interaction?.overlay}
      {layer && (
        <EditingLayer
          gestures={layer}
          size={layer.size}
          active={layer.sectionActive}
          onResize={layer.onResizeSection}
          widthLocked={interaction?.widthLocked}
        />
      )}
    </div>
  );
}

/** Miniatura cuadrada de un componente, reducida para que quepa entera. */
export function ComponentThumb({ def, size = 44 }: { def: ComponentDef; size?: number }) {
  const scale = Math.min(1, size / Math.max(def.width, def.height, 1));

  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-white"
      style={{ width: size, height: size }}
    >
      <span className="block" style={{ zoom: scale }}>
        <ComponentView def={def} />
      </span>
    </span>
  );
}
