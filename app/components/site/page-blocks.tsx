"use client";

import { memo, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { FullBleedContext } from "../viewport/page-width";
import { MIN_BLEED_WIDTH, visiblePaint } from "./full-bleed";
import { canEditBlock } from "../auth/access";
import { useAuth } from "../auth/auth-context";
import { useBehaviors } from "../behaviors/use-behaviors";
import { BindingBadge } from "../data-sources/binding-badge";
import { RepeatedBlock } from "../data-sources/repeated-block";
import { useDataDrop } from "../data-sources/use-data-drop";
import { useDropData } from "../data-sources/use-drop-data";
import { CodeBlockView } from "../code/code-block-view";
import { useSharedAssets } from "../code/use-shared-assets";
import { useWorkbench } from "../workbench/workbench-context";
import { useFormatMenu } from "../format/format-menu-context";
import { useLinkResolver } from "../dynamic/use-link-resolver";
import { useNavigation } from "../navigation/navigation-context";
import { boxStyle, pixelsOf } from "../styles/apply";
import { adaptToDevice } from "../responsive/adapt";
import { CellWidth } from "../responsive/available-context";
import { availableWidth, contentWidth, DEVICE_NAME, isAdaptive } from "../responsive/devices";
import { fitDesktopWidth } from "../responsive/desktop-fit";
import { isHiddenOn } from "../responsive/hidden-on";
import { sideMargin } from "../responsive/page-margin";
import { marginSides } from "./margin-sides";
import { foldOf } from "../responsive/fold-model";
import { FoldedView } from "../responsive/folded-view";
import { MenuLayer } from "../responsive/menu-layer";
import { menuSetup } from "../responsive/menu-model";
import { useStyles } from "../styles/use-styles";
import { BackgroundLayers } from "../background/background-layers";
import { hasBackground, spanStyle, stretches } from "../background/background-css";
import { useViewport } from "../viewport/viewport-context";
import { CodeButton } from "./code-button";
import { clampCanvasSize, type ResizeAnchor } from "../canvas-editing/limits";
import { useCanvasSettings } from "../canvas-editing/settings-context";
import { EMPTY_TEXT } from "./text-rules";
import { measurePlacement } from "../placement/measure-placement";
import { ContentButton } from "../code-data/content-button";
import { anchoredPlacement } from "../placement/anchored-placement";
import { bleedsToEdges } from "./bleed";
import { codeOf, isCodeBlock } from "./code-source";
import { ComponentView, type ElementInteraction } from "./component-view";
import { addCardToComponent, addButtonToComponent, deleteCardFromComponent, duplicateCardInComponent, reorderCardInComponent, reorderElementInComponent, moveElementOrderInComponent } from "./container-card-rules";
import { customClasses, customCss, isFlowLayout, targetKey } from "./custom-code";
import { isNavOrFooter } from "./element-style";
import { HiddenPlaceholder } from "./hidden-placeholder";
import { applyOverrides, type Resolver } from "./overrides";
import { selectionOf, toggleBlock } from "./multi-select";
import type { Placement } from "../placement/types";
import { splitBlocks } from "./rules";
import { useComponents, usePages, useSiteDispatch, useSiteRef } from "./site-context";
import { useSiteSelector } from "./site-selector";
import { useBlockGestures } from "./use-block-gestures";
import { EditingLayer } from "../canvas-editing/editing-layer";
import type { Size } from "../canvas-editing/limits";
import { placementAttributes, placementStyle } from "../placement/placement-style";
import { PlacementGrip } from "../placement/placement-grip";
import { LockClosedIcon, LockOpenIcon } from "../icons/lock-icons";
import { reordersOnDrag, useFlowReorder } from "../placement/use-flow-reorder";
import { usePlacementDrag } from "../placement/use-placement-drag";
import { PLACE_KEY, SECTION_KEY, type BlockBox, type BlockInstance, type ComponentDef, type HideTarget, type Page } from "./types";
import { VisibilityEye } from "./visibility-eye";

/** Las esquinas de la caja de un bloque: píxeles, o el valor de una variable de tamaño. */
function boxRadius(radius: BlockBox["radius"], resolve: Resolver): number | undefined {
  if (radius === undefined) return undefined;
  return typeof radius === "number" ? radius : pixelsOf(resolve(radius), 0);
}

interface PageBlockProps {
  page: Page;
  block: BlockInstance;
  /** Solo los bloques de la página actual se seleccionan y se quitan. */
  interactive: boolean;
  slot?: "top" | "body" | "bottom";
}

const NO_PAGES: Page[] = [];

/**
 * Un componente colocado en una página, con las reglas de apariencia y su formato propio aplicados.
 * Lee del sitio solo lo suyo (con selectores), así que mover o seleccionar otra sección no lo redibuja.
 */
function PageBlockView({ page, block, interactive, slot }: PageBlockProps) {
  const components = useSiteSelector((s) => s.components);
  const libraries = useSiteSelector((s) => s.libraries);
  const picked = useSiteSelector((s) => s.selectedId === block.id);
  const selectedElementId = useSiteSelector((s) => (s.selectedId === block.id ? s.selectedElementId : null));
  const alsoSelectedIds = useSiteSelector((s) => (s.selectedId === block.id ? s.alsoSelectedIds : undefined));
  const inMultiple = useSiteSelector((s) => Boolean(s.selectedBlockIds?.includes(block.id)));
  const usesOfComponent = useSiteSelector((s) => s.pages.reduce((n, p) => n + p.blocks.filter((b) => b.componentId === block.componentId).length, 0));
  const siteNow = useSiteRef();
  /** La selección de secciones al ocurrir algo (un clic, un arrastre): leerla al dibujar volvería a dibujar todas. */
  const currentSelection = () => selectionOf({ selectedId: siteNow.current.selectedId, selectedBlockIds: siteNow.current.selectedBlockIds });
  const dispatch = useSiteDispatch();
  const { settings: canvasSettings } = useCanvasSettings();
  const scope = canvasSettings.scope;
  const styles = useStyles(page.id);
  const { mode, followLink } = useNavigation();
  // Las páginas solo hacen falta al probar el sitio (para nombrar los destinos de los enlaces).
  const pages = useSiteSelector((s) => (mode === "preview" ? s.pages : NO_PAGES));
  const { openFormatMenu } = useFormatMenu();
  const withParams = useLinkResolver(block);
  const fullPage = useContext(FullBleedContext);
  // El fondo liso con que se dibuja la sección (también el que viene de clases o CSS propios), para extenderlo a los bordes.
  const [painted, setPainted] = useState<string | null>(null);
  // Un bloque de código mide lo que pinta su iframe (no el lienzo del componente): se mide para que las manijas no salten.
  const [codeBox, setCodeBox] = useState<Size | null>(null);

  const behaviors = block.behaviors ?? [];
  const sectionBehaviors = behaviors.filter((b) => b.scope === SECTION_KEY);
  const { ref, props: behaviorProps } = useBehaviors(block.id, sectionBehaviors, mode === "preview");

  const shared = useSharedAssets(block.id);
  const { openFile } = useWorkbench();

  const def = components.find((c) => c.id === block.componentId);
  const resolve = def && styles.resolver(def.id);
  const flow = isFlowLayout(def?.styles?.[SECTION_KEY], block.custom?.[SECTION_KEY]);

  const { device } = useViewport();
  const adaptive = isAdaptive(device);

  const isHeaderOrFooter =
    slot === "top" ||
    slot === "bottom" ||
    block.slot === "header" ||
    block.slot === "footer" ||
    def?.category === "navigation" ||
    Boolean(def?.id.toLowerCase().includes("header")) ||
    Boolean(def?.id.toLowerCase().includes("footer")) ||
    Boolean(def?.name.toLowerCase().includes("cabecera")) ||
    Boolean(def?.name.toLowerCase().includes("pie"));
  // Encabezado, barra de navegación o pie (o sección en flujo): su ancho lo decide la página, no sus manijas.
  const widthLocked = !!def && (flow || isNavOrFooter(def, isHeaderOrFooter));

  const isSharedComponent = Boolean(def) && usesOfComponent > 1;

  const saveComponent = useCallback(
    (updated: ComponentDef): ComponentDef => {
      if (!def) return updated;
      if (isSharedComponent && block.scope !== "global" && !isHeaderOrFooter) {
        const newComponentId = crypto.randomUUID();
        const pageName = page?.name || "Página";
        const forked: ComponentDef = {
          ...updated,
          id: newComponentId,
          name: `${def.name} (${pageName})`,
          styles: updated.styles ? { ...updated.styles } : undefined,
        };
        dispatch({ type: "component/save", component: forked });
        dispatch({
          type: "block/replace-component",
          pageId: page.id,
          blockId: block.id,
          componentId: newComponentId,
        });
        return forked;
      } else {
        dispatch({ type: "component/save", component: updated });
        return updated;
      }
    },
    [def, isSharedComponent, block.scope, block.id, isHeaderOrFooter, page?.id, page?.name, dispatch],
  );

  const isOverlay = block.placementMode === "overlay";
  // Encabezados y pies de página siempre se mantienen en el flujo de la página (arriba y abajo), nunca sobreponen.
  // Fuera del escritorio las secciones se apilan en el flujo: la posición libre es solo de secciones del cuerpo en escritorio.
  const placement = adaptive || isHeaderOrFooter || block.placementMode === "flow" ? undefined : block.placement;

  // En tablet y móvil la sección se adapta sola o usa el diseño que la persona definió para ese dispositivo.
  // En escritorio el margen lateral reduce el ancho útil y la sección se escala a él, sin tocar su definición.
  const formatted = def && resolve && applyOverrides(styles.component(def), block, resolve);
  const cell = useContext(CellWidth);
  const margin = sideMargin(device, page.sideMargin);
  const available = cell ?? availableWidth(device, margin);
  const fitted = formatted
    ? fitDesktopWidth(formatted, device, cell ?? contentWidth(device, margin), { flow, locked: widthLocked, placed: !!placement })
    : formatted;
  const view = fitted && adaptToDevice(fitted, block, device, flow, available);
  const wideEnough = (view?.width ?? 0) >= MIN_BLEED_WIDTH;
  useLayoutEffect(() => {
    const canvas = fullPage && wideEnough ? ref.current?.querySelector<HTMLElement>("[data-canvas]") : null;
    setPainted(canvas ? visiblePaint(canvas) : null);
  }, [ref, fullPage, wideEnough, block.custom, def?.styles, view]);
  const manual = adaptive && block.responsive?.[device] !== undefined;
  const menu = formatted ? menuSetup(formatted, block, device) : null;

  // Una cuenta con acceso limitado solo edita las secciones que se le asignaron; el resto se ve pero no se toca.
  const { currentUser } = useAuth();
  const permissionLocked = !canEditBlock(currentUser, page.id, block.id);
  const editing = interactive && mode === "edit" && !permissionLocked;
  const isBlockLocked = Boolean(block.locked);
  // Con acceso limitado se remarca lo que sí puede cambiar y se atenúa el resto.
  const limited = interactive && mode === "edit" && !!currentUser?.access?.scope;
  const selected = editing && picked;
  // Un bloque de código puro (la plantilla «Bloque de código») es solo su iframe. Una sección de plantilla que
  // además tiene código propio pinta su componente y, debajo, el iframe con ese código.
  const blockCode = codeOf(block, components);
  const pureCode = isCodeBlock(block, components);
  // Añadido pero aún vacío: no se dibuja una caja vacía bajo la sección; el iframe aparece al escribir algo.
  const extraCode =
    !!blockCode &&
    !pureCode &&
    [blockCode.html, blockCode.css, blockCode.js].some((part) => part.trim() !== "");
  // En un bloque de código la caja real la pinta el iframe: se mide y se le pasa a los gestos para que las manijas no salten.
  const codeRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = codeRef.current;
    if (!node || !pureCode) return;
    const measure = () => setCodeBox({ width: node.offsetWidth, height: node.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [pureCode]);
  const gestureView = view && pureCode && codeBox ? { ...view, ...codeBox } : view;
  const ownGestures = useBlockGestures({
    pageId: page.id,
    blockId: block.id,
    view: gestureView,
    selected,
    selectedElementIds: selected && selectedElementId ? [selectedElementId, ...(alsoSelectedIds ?? [])] : [],
    device,
  });
  // Agrandar desde la izquierda o desde arriba mueve la posición: una sección que sigue el flujo se coloca primero donde está.
  const placeWhereItIs = (anchor?: { left?: boolean; top?: boolean }) => {
    if (placement || adaptive || !(anchor?.left || anchor?.top) || !ref.current) return;
    const here = measurePlacement(ref.current);
    if (here) dispatch({ type: "block/place", pageId: page.id, blockId: block.id, placement: here });
  };
  const gestures = {
    ...ownGestures,
    onResizeSection: (size: Partial<Size>, anchor?: ResizeAnchor) => {
      placeWhereItIs(anchor);
      ownGestures.onResizeSection(size, anchor);
    },
  };
  // La caja de la sección se redimensiona siempre que se pueda editar, aunque sus elementos no se muevan solos.
  const layer = editing && !isBlockLocked && (!adaptive || manual) ? gestures : undefined;
  // Con varias secciones marcadas, arrastrar una mueve todas: se anota dónde estaba cada una al agarrar.
  const groupOrigins = useRef<Record<string, Placement> | null>(null);
  // Un encabezado o pie en flujo ocupa el ancho de la página: arrastrarlo lo soltaría como un bloque flotante recortado.
  const canDragPlacement = editing && !adaptive && !isBlockLocked && (!isHeaderOrFooter || isOverlay);
  const move = usePlacementDrag({
    enabled: canDragPlacement,
    onBegin: () => {
      const ids = currentSelection();
      const group = ids.length > 1 && ids.includes(block.id) ? page.blocks.filter((b) => ids.includes(b.id) && b.placement) : [];
      groupOrigins.current = group.length > 1 ? Object.fromEntries(group.map((b) => [b.id, b.placement!])) : null;
    },
    onPlace: (placement) => {
      const origins = groupOrigins.current;
      if (origins) dispatch({ type: "block/place-group", pageId: page.id, anchorId: block.id, placement, origins });
      else dispatch({ type: "block/place", pageId: page.id, blockId: block.id, placement });
    },
    onTransfer: (toPageId, placement) =>
      dispatch({ type: "block/transfer", fromPageId: page.id, toPageId, blockId: block.id, placement }),
  });
  // Una sección en flujo se reordena al arrastrarla; una flotante (colocada) se mueve libremente.
  const reorder = useFlowReorder({
    enabled: editing && !adaptive && !isBlockLocked,
    blockId: block.id,
    onReorder: (beforeId) => {
      const group = currentSelection();
      dispatch({ type: "block/reorder", pageId: page.id, blockId: block.id, alsoIds: group.length > 1 && group.includes(block.id) ? group : undefined, beforeId });
    },
  });
  // Una sección más angosta que la página (o sin otras en flujo) no se reordena: se coloca donde está y se mueve libre.
  const startMove = placement
    ? move.startDrag
    : (e: ReactPointerEvent<HTMLElement>) => {
        if (canDragPlacement && ref.current && !reordersOnDrag(ref.current, block.id)) {
          placeWhereItIs({ top: true });
          return move.startDrag(e);
        }
        reorder.startDrag(e);
      };
  const dropData = useDropData(page.id, block, view?.elements ?? []);
  const sectionDrop = useDataDrop((ref) => dropData(ref, null), editing && !pureCode);
  if (!def || !view || !resolve) return null;

  // Vista previa a todo el ancho: lo marcado «Todo el ancho» y lo diseñado de borde a borde llegan a los bordes de la página.
  const autoFill = fullPage && !placement && !stretches(block.box?.span) && !pureCode ? painted : null;
  // Los bloques de los slots superior e inferior ya viven en un contenedor que sangra hasta los bordes de la hoja
  // (ver PageBlocks): si la sección sangrara otra vez, su caja se saldría 40 px por costado y recortaría su contenido.
  const inBleedSlot = slot === "top" || slot === "bottom";
  const bleeds = inBleedSlot
    ? false
    : bleedsToEdges({
        fullPage,
        placed: !!placement,
        stretches: stretches(block.box?.span),
        autoFill: autoFill !== null,
        isHeaderOrFooter,
        hasExplicitContentSpan: block.box?.span === "content",
      });

  const setHidden = (target: HideTarget, hidden: boolean) => dispatch({ type: "hidden/set", target, hidden });
  const blockTarget: HideTarget = { kind: "block", pageId: page.id, blockId: block.id };

  // Oculto: no se ve. Al editar queda un ojo en su lugar para volver a mostrarlo.
  const hiddenHere = isHiddenOn(block.hiddenOn, device);
  if (block.hidden || hiddenHere) {
    if (mode !== "edit") return null;
    return (
      <HiddenPlaceholder
        dataBlockId={block.id}
        onDelete={interactive ? () => dispatch({ type: "block/remove", id: block.id }) : undefined}
        label={hiddenHere ? `Sección oculta en ${DEVICE_NAME[device].plain} · ${def.name}` : `Sección oculta · ${def.name}`}
        onShow={() =>
          hiddenHere
            ? dispatch({ type: "responsive/hide", pageId: page.id, blockId: block.id, device, hidden: false })
            : setHidden(blockTarget, false)
        }
      />
    );
  }

  const select = () => dispatch({ type: "block/select", id: block.id });
  // Ctrl o Mayús + clic: esta sección se suma a la selección (o se quita si ya estaba), para mover o borrar varias a la vez.
  const toggleSelect = () =>
    dispatch({ type: "block/select-many", ids: toggleBlock(currentSelection(), block.id), pageId: page.id });
  // Una figura dibujada mide exactamente lo dibujado: sin relleno ni fondo de caja.
  const box = def.drawn ? { padding: 0 } : boxStyle(styles.block(def));
  const css = customCss(block);

  // Los enlaces y el formato de los elementos se editan en todas las páginas; el resto, solo en la actual.
  const interaction: ElementInteraction = {
    mode,
    componentId: def.id,
    blockId: block.id,
    links: def.links,
    pages,
    behaviors,
    classes: Object.fromEntries(
      [...new Set([...Object.keys(def.styles ?? {}), ...Object.keys(block.custom ?? {})])].map((key) => [key, customClasses(block, key, def)]),
    ),
    flow,
    device,
    isHeaderOrFooter,
    onMoveBlock: placement ? (canDragPlacement ? move.startDrag : undefined) : reorder.startDrag,
    // En una sección en flujo (flex o grid) la posición la decide el layout, no el ratón: sus elementos no se
    // mueven, pero la caja sí se redimensiona con sus propias manijas (`sectionGestures`).
    // En tablet o móvil solo se arrastra si la persona definió ese diseño; en automático lo calcula el CMS.
    gestures: layer && !flow ? layer : undefined,
    sectionGestures: layer && flow ? layer : undefined,
    widthLocked,
    selectedElementId: selected ? selectedElementId : null,
    alsoSelectedIds: selected ? alsoSelectedIds : undefined,
    onFollow: (link, elementId) => followLink(withParams(link, elementId)),
    // Según el alcance elegido, el texto cambia solo en este bloque o en el componente (y en todos sus bloques).
    onEditText: (elementId, text) =>
      scope === "block"
        ? dispatch({ type: "block/style", pageId: page.id, blockId: block.id, elementIds: [elementId], patch: { text: text.trim() === "" ? EMPTY_TEXT : text } })
        : dispatch({ type: "component/text", componentId: def.id, pageId: page.id, blockId: block.id, elementId, text }),
    onToggleHidden: (elementId, hidden) =>
      setHidden({ kind: "element", pageId: page.id, blockId: block.id, elementId }, hidden),
    onContextMenu: (elementId, point) =>
      openFormatMenu({ kind: "element", pageId: page.id, blockId: block.id, elementId }, point),
    onOpenCode: (elementId) => openFile({ kind: "custom-css", pageId: page.id, blockId: block.id, key: elementId }),
    onReorderFlow: editing && !isBlockLocked && !isHeaderOrFooter
      ? (elementId, direction) => {
          const updated = moveElementOrderInComponent(def, elementId, direction);
          saveComponent(updated);
        }
      : undefined,
    onReorderElement: editing && !isBlockLocked && !isHeaderOrFooter
      ? (sourceId, targetId, position) => {
          const updated = reorderElementInComponent(def, sourceId, targetId, position);
          saveComponent(updated);
        }
      : undefined,
    onDuplicateCard: editing && !isBlockLocked && !isHeaderOrFooter
      ? (elementId) => {
          const { component: updated, newCardId } = duplicateCardInComponent(def, elementId);
          saveComponent(updated);
          dispatch({ type: "element/select", id: newCardId });
        }
      : undefined,
    onAddCard: editing && !isBlockLocked && !isHeaderOrFooter
      ? () => {
          const { component: updated, newCardId } =
            def.category === "buttons"
              ? (() => {
                  const res = addButtonToComponent(def);
                  return { component: res.component, newCardId: res.newButtonId };
                })()
              : addCardToComponent(def);
          saveComponent(updated);
          dispatch({ type: "element/select", id: newCardId });
        }
      : undefined,
    addCardLabel: isHeaderOrFooter ? undefined : def.category === "buttons" ? "Botón" : "Tarjeta",
    onDeleteCard: editing && !isBlockLocked && !isHeaderOrFooter
      ? (elementId) => {
          const updated = deleteCardFromComponent(def, elementId);
          saveComponent(updated);
          dispatch({ type: "element/select", id: null });
        }
      : undefined,
    bindings: block.bindings,
    repeat: block.repeat,
    onDropData: dropData,
    onBind: (elementId, ref) => dispatch({ type: "binding/set", pageId: page.id, blockId: block.id, elementId, ref }),
    onUpdateElement: editing && !isBlockLocked
      ? (elementId, patch) => {
          dispatch(
            scope === "component"
              ? {
                  type: "component/element",
                  componentId: def.id,
                  pageId: page.id,
                  blockId: block.id,
                  elementId,
                  patch,
                }
              : {
                  type: "block/style",
                  pageId: page.id,
                  blockId: block.id,
                  elementIds: [elementId],
                  patch,
                }
          );
        }
      : undefined,
    onSelect: (elementId, add) => {
      if (!interactive) return;
      // Con otra sección ya seleccionada, Ctrl+clic en esta suma la sección entera (no solo uno de sus elementos).
      if (add && !selected && currentSelection().length > 0) return toggleSelect();
      if (!add || !selected) select();
      if (!isBlockLocked) {
        dispatch({ type: "element/select", id: elementId, add: add && selected });
      }
    },
  };

  const backdrop = block.box?.backdrop;
  const background = (block.box?.background && resolve(block.box.background)) || box.background;

  // El botón del menú va sobre la sección, junto con su panel.
  const menuLayer = menu && (
    <MenuLayer
      setup={menu}
      view={view}
      blockId={block.id}
      live={mode === "preview"}
      links={def.links}
      behaviors={behaviors}
      background={typeof background === "string" ? background : undefined}
      onFollow={interaction.onFollow}
    />
  );

  const editProps = {
    role: "button",
    tabIndex: 0,
    "aria-pressed": selected,
    "aria-label": `Seleccionar ${def.name}`,
    onClick: (e: MouseEvent) => (e.ctrlKey || e.metaKey || e.shiftKey ? toggleSelect() : select()),
    onKeyDown: (e: KeyboardEvent) => e.key === "Enter" && select(),
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
      select();
      openFormatMenu({ kind: "block", pageId: page.id, blockId: block.id }, { x: e.clientX, y: e.clientY });
    },
  };

  return (
    <div
      ref={ref}
      data-block-id={block.id}
      data-component={def.id}
      {...placementAttributes(placement)}
      {...(placement && !placement.fixed && stretches(block.box?.span) ? { "data-bleed": "" } : {})}
      // El destino de la sección es su lienzo (ver ComponentView); en un bloque de código, la caja entera.
      {...(pureCode ? { "data-target": targetKey(block.id, SECTION_KEY) } : {})}
      {...(placement && !pureCode ? { "data-target": targetKey(block.id, PLACE_KEY) } : {})}
      {...behaviorProps}
      {...(behaviorProps.onClick ? { "data-interactive": "" } : {})}
      {...sectionDrop.handlers}
      className={`group ${placement ? "absolute" : "relative"} ${move.dragging ? "z-50" : ""} ${limited && permissionLocked ? "opacity-40 saturate-50" : ""} ${limited && !permissionLocked ? "outline-2 outline-dashed outline-accent/70 outline-offset-2" : ""} ${
        customClasses(block, SECTION_KEY, def).includes("w-fit")
          ? "w-fit"
          : flow || pureCode || stretches(block.box?.span) || autoFill || isHeaderOrFooter || bleeds || !placement
            ? "w-full"
            : "w-fit"
      } ${customClasses(block, SECTION_KEY, def).includes("mx-auto") ? "mx-auto" : ""} max-w-full ${
        (selected && selectedElementId === null) || (editing && inMultiple)
          ? isBlockLocked
            ? "ring-2 ring-amber-500/80"
            : "ring-2 ring-accent"
          : editing
            ? isBlockLocked
              ? "hover:ring-1 hover:ring-amber-500/60"
              : "hover:ring-1 hover:ring-accent/50"
            : ""
      } ${pureCode ? customClasses(block, SECTION_KEY) : ""}`}
      style={{
        // Siempre los cuatro lados por separado: alternar `margin` con `marginLeft` al sangrar hace que React avise.
        ...marginSides(block.box?.marginY !== undefined ? `${block.box.marginY}px 0` : box.margin),
        // Una sección que pasó de «libre» a «flujo» conserva su separación de lo de arriba (solo en flujo: colocada, movería su posición).
        ...(!placement && block.box?.marginTop !== undefined ? { marginTop: `${block.box.marginTop}px` } : {}),
        paddingTop: block.box?.paddingY !== undefined ? `${block.box.paddingY}px` : undefined,
        paddingBottom: block.box?.paddingY !== undefined ? `${block.box.paddingY}px` : undefined,
        ...(block.box?.blend ? { mixBlendMode: block.box.blend } : {}),
        ...placementStyle(placement),
        // El encabezado se queda fijo arriba al desplazar la página: la navegación siempre está a mano.
        ...(slot === "top" && !placement && block.menu ? { position: "sticky" as const, top: 0, zIndex: 40 } : {}),
        // Una sección colocada de ancho completo (o pantalla completa) llega a los bordes de la página, no al ancho del diseño.
        ...(fullPage && placement && !placement.fixed && stretches(block.box?.span) ? { left: 0, width: "100%", maxWidth: "none" } : {}),
        // Una sección fija que ocupa todo el ancho o la pantalla cubre la ventana entera (pantalla de carga, barra fija).
        ...(placement?.fixed && stretches(block.box?.span) ? { left: 0, top: 0, width: "100vw", maxWidth: "none" } : {}),
        ...(bleeds ? { marginLeft: "calc(var(--cms-side) * -1)", marginRight: "calc(var(--cms-side) * -1)", width: "calc(100% + 2 * var(--cms-side))", maxWidth: "none" } : {}),
        // Un bloque de código con tamaño propio dibuja su anillo a ese ancho, no a todo lo disponible.
        // Un encabezado o pie de código conserva el ancho de la página: solo su alto es propio.
        ...(pureCode && (block.size?.width ?? (def.category === "Código" && def.width ? def.width : undefined)) && !widthLocked
          ? {
              width: block.size?.width ?? def.width,
              maxWidth: "100%",
              marginInline: "auto",
            }
          : {}),
        // Un bloque de código colocado sin tamaño propio conserva el ancho que tenía al colocarlo: con «w-full» abarcaría toda la página y moverlo no se notaría.
        ...(pureCode && placement && !placement.fixed && !block.size?.width ? { width: placement.width, maxWidth: "none" } : {}),
      }}
    >
      {css && <style>{css}</style>}
      {sectionDrop.over && <span aria-hidden className="pointer-events-none absolute inset-0 z-10 border-2 border-emerald-500 bg-emerald-500/10" />}
      {editing && block.repeat && (
        <BindingBadge
          label="Se repite por cada elemento de"
          reference={block.repeat}
          onClear={() => dispatch({ type: "repeat/set", pageId: page.id, blockId: block.id, ref: null })}
          className="absolute top-1 left-1 z-10"
        />
      )}

      <div
        {...(editing ? editProps : {})}
        // Fuera de la edición (vista previa) lo que sobresale por los lados se recorta (no se desplaza): así un efecto que mueve o agranda
        // la sección no hace aparecer barras de desplazamiento.
        // Un bloque de código va sin relleno: lo que se mide (y lo que redimensionan las manijas) es la caja del iframe.
        className={`max-w-full ${pureCode ? "p-0" : isHeaderOrFooter || bleeds || !placement ? "p-0 w-full" : customClasses(block, SECTION_KEY, def).includes("w-fit") ? "p-1 w-fit" : "p-1"} ${mode === "preview" ? "overflow-x-clip" : ""}`}
        style={{
          // Un componente que ya ocupa todo el ancho de la hoja va sin relleno: con él se correría y se saldría por la derecha.
          padding: isHeaderOrFooter || bleeds || pureCode || !placement || (view?.width ?? 0) >= available ? 0 : box.padding,
          background: background ?? autoFill ?? undefined,
          borderRadius: isHeaderOrFooter || bleeds || stretches(block.box?.span) ? 0 : (boxRadius(block.box?.radius, resolve) ?? box.borderRadius),
          ...(customClasses(block, SECTION_KEY, def).includes("w-fit")
            ? { width: "fit-content" }
            : isHeaderOrFooter || bleeds || !placement
              ? { width: "100%", display: "block" }
              : spanStyle(autoFill ? "width" : block.box?.span, placement !== undefined && !placement.fixed, fullPage)),
          ...(hasBackground(backdrop) ? { position: "relative", isolation: "isolate" } : {}),
        }}
      >
        {hasBackground(backdrop) && <BackgroundLayers bg={backdrop} />}
        {pureCode ? (
          // La caja del bloque: aquí se mide y aquí viven las manijas de redimensionado.
          <div ref={codeRef} className="relative">
            <CodeBlockView
              code={blockCode!}
              libraries={libraries}
              shared={shared}
              name={def.name}
              editing={editing}
              width={adaptive ? undefined : block.size?.width}
              height={adaptive ? undefined : block.size?.height}
              onEdit={() => openFile({ kind: "block-html", pageId: page.id, blockId: block.id })}
            />
            {/* En tablet/móvil el tamaño propio no se toca: ahí el bloque se adapta, no se redimensiona a mano. */}
            {editing && !isBlockLocked && !adaptive && codeBox && (
              <EditingLayer
                gestures={gestures}
                size={gestures.size}
                active={selected}
                widthLocked={widthLocked}
                // El tamaño guardado va siempre al bloque: cada bloque de código tiene el suyo (el alcance «componente» no aplica).
                onResize={(next, anchor) => {
                  // Solo cambia un eje por arrastre; el otro se completa con lo medido.
                  const size = { width: next.width ?? codeBox.width, height: next.height ?? codeBox.height };
                  placeWhereItIs(anchor);
                  dispatch({ type: "block/size", pageId: page.id, blockId: block.id, size });
                  // Colocado: al agarrar el lado izquierdo o el de arriba se mueve también la posición, y el lado contrario se queda.
                  if (placement) {
                    const to = clampCanvasSize(size, []);
                    dispatch({ type: "block/place", pageId: page.id, blockId: block.id, placement: anchoredPlacement(placement, codeBox, to, anchor) });
                  }
                }}
              />
            )}
            {editing && selected && <ContentButton
                target={{ kind: "block", pageId: page.id, blockId: block.id }}
                className="absolute right-2 top-2 z-30 h-7 rounded-md bg-accent px-3 text-xs font-medium text-white shadow cursor-pointer"
              />}
          </div>
        ) : (
          <>
            <FoldedView
              fold={foldOf(block, device)}
              view={view}
              blockId={block.id}
              editing={editing}
              background={typeof background === "string" ? background : undefined}
              render={(shown, extra) => (
                <ComponentView def={shown} interaction={{ ...interaction, overlay: <>{menuLayer}{extra}</> }} />
              )}
            />
            {/* El código propio de una sección de plantilla se pinta debajo de su componente, sin tocarlo. */}
            {extraCode && blockCode && (
              <div className="relative mt-2 w-full">
                <CodeBlockView
                  code={blockCode}
                  libraries={libraries}
                  shared={shared}
                  name={def.name}
                  editing={editing}
                  onEdit={() => openFile({ kind: "block-html", pageId: page.id, blockId: block.id })}
                />
              </div>
            )}
          </>
        )}
      </div>

      {editing && (
        <>
          <VisibilityEye
            hidden={false}
            label={def.name}
            onToggle={() => setHidden(blockTarget, true)}
            className={`absolute -top-2 -left-2 focus:flex ${selected ? "flex" : "hidden group-hover:flex"}`}
          />
          {selected && selectedElementId === null ? (
            <div
              className={`absolute -top-3.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 rounded-md border px-1.5 py-0.5 shadow-lg backdrop-blur-xs transition-colors ${
                isBlockLocked
                  ? "border-amber-500/50 bg-canvas/95 ring-1 ring-amber-500/20"
                  : "border-line bg-canvas/95"
              }`}
            >
              {!isHeaderOrFooter && (
                <>
                  <button
                    type="button"
                    title={isBlockLocked ? "Sección bloqueada · Desbloquea para mover" : "Subir sección en la página"}
                    aria-label="Subir sección"
                    disabled={isBlockLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isBlockLocked) return;
                      dispatch({ type: "block/move", pageId: page.id, blockId: block.id, direction: -1 });
                    }}
                    className={`flex h-5 w-5 items-center justify-center rounded text-xs font-bold transition-colors ${
                      isBlockLocked
                        ? "cursor-not-allowed opacity-30 text-ink-dim hover:bg-transparent"
                        : "text-ink hover:bg-hover active:scale-95"
                    } cursor-pointer`}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    title={isBlockLocked ? "Sección bloqueada · Desbloquea para mover" : "Bajar sección en la página"}
                    aria-label="Bajar sección"
                    disabled={isBlockLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isBlockLocked) return;
                      dispatch({ type: "block/move", pageId: page.id, blockId: block.id, direction: 1 });
                    }}
                    className={`flex h-5 w-5 items-center justify-center rounded text-xs font-bold transition-colors ${
                      isBlockLocked
                        ? "cursor-not-allowed opacity-30 text-ink-dim hover:bg-transparent"
                        : "text-ink hover:bg-hover active:scale-95"
                    } cursor-pointer`}
                  >
                    ↓
                  </button>
                  <span className="h-3 w-px bg-line" />
                  <PlacementGrip
                    label={def.name}
                    onStart={startMove}
                    onSelect={select}
                    disabled={isBlockLocked}
                    className="relative flex"
                  />
                  <span className="h-3 w-px bg-line" />
                </>
              )}
              {isHeaderOrFooter && (
                <span className="text-[10px] font-semibold text-accent px-1">
                  {slot === "top" || block.slot === "header" || def.category === "navigation" ? "Encabezado" : "Pie de página"}
                </span>
              )}
              <button
                type="button"
                aria-label={isBlockLocked ? "Desbloquear sección" : "Bloquear sección"}
                aria-pressed={isBlockLocked}
                title={
                  isBlockLocked
                    ? "Desbloquear sección (actualmente bloqueada)"
                    : "Bloquear sección (no se podrá mover)"
                }
                onClick={(e) => {
                  e.stopPropagation();
                  dispatch({
                    type: "block/lock",
                    pageId: page.id,
                    blockId: block.id,
                    locked: !isBlockLocked,
                  });
                }}
                className={`flex h-5 w-5 items-center justify-center rounded transition-colors active:scale-95 ${
                  isBlockLocked
                    ? "bg-amber-500/25 text-amber-400 hover:bg-amber-500/35 shadow-xs"
                    : "text-ink-dim hover:text-ink hover:bg-hover"
                } cursor-pointer`}
              >
                {isBlockLocked ? <LockClosedIcon className="h-3.5 w-3.5" /> : <LockOpenIcon className="h-3.5 w-3.5" />}
              </button>
            </div>
          ) : isBlockLocked ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                select();
              }}
              title={`${def.name} está bloqueada · Clic para desbloquear`}
              className={`absolute -top-3 left-1/2 -translate-x-1/2 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-amber-500/40 bg-canvas/95 text-amber-400 shadow backdrop-blur-xs transition-transform active:scale-95 ${
                selected ? "flex" : "hidden group-hover:flex"
              } cursor-pointer`}
            >
              <LockClosedIcon className="h-3.5 w-3.5" />
            </button>
          ) : !isHeaderOrFooter ? (
            <PlacementGrip
              label={def.name}
              onStart={startMove}
              onSelect={select}
              className={`absolute -top-3 left-1/2 -translate-x-1/2 focus:flex ${selected ? "flex" : "hidden group-hover:flex"}`}
            />
          ) : null}
          {selected && selectedElementId === null && !pureCode && (
            <CodeButton
              label="Abrir el código de la sección en el editor"
              onOpen={() => openFile({ kind: "block-html", pageId: page.id, blockId: block.id })}
              className="absolute -top-2 right-5"
            />
          )}
          {!isBlockLocked && (
            <button
              type="button"
              aria-label={`Quitar ${def.name} de la página`}
              onClick={() => dispatch({ type: "block/remove", id: block.id })}
              className="absolute -top-2 -right-2 hidden h-6 w-6 items-center justify-center rounded-full bg-black/80 text-white group-hover:flex focus:flex cursor-pointer"
            >
              ×
            </button>
          )}
        </>
      )}
    </div>
  );
}

const PageBlock = memo(PageBlockView);

interface PageBlocksProps {
  page: Page;
  /** Solo los bloques de la página actual se seleccionan y se quitan. */
  interactive: boolean;
  /** Las barras de navegación van arriba (top), el contenido en el centro (body) y el pie abajo (bottom). */
  slot: "top" | "body" | "bottom";
}

/** Los componentes colocados en una página. */
export function PageBlocks({ page, interactive, slot }: PageBlocksProps) {
  const components = useComponents();
  const pages = usePages();
  const styles = useStyles(page.id);

  const { device } = useViewport();
  // El encabezado solo queda fijo al hacer scroll en «Probar»; al editar se queda en su sitio.
  const { mode } = useNavigation();
  const blocks = splitBlocks(page, components, pages)[slot];
  if (!blocks || blocks.length === 0) return null;
  const margin = sideMargin(device, page.sideMargin);

  const isTop = slot === "top";
  const isBottom = slot === "bottom";

  return (
    <div
      className={`flex flex-col ${
        isTop
          ? `${mode === "preview" ? "sticky top-0 z-50" : "overflow-hidden"} -mx-10 mb-0 w-[calc(100%+5rem)] max-w-none`
          : isBottom
            ? "-mx-10 mt-auto pt-8 w-[calc(100%+5rem)] max-w-none"
            : "mt-0 gap-6 flex-1"
      }`}
      style={{
        gap: isTop || isBottom ? undefined : styles.page.gap,
        ...(isTop
          ? {
              marginLeft: "calc(var(--page-px, 2.5rem) * -1)",
              marginRight: "calc(var(--page-px, 2.5rem) * -1)",
              marginTop: "calc(var(--page-pt, var(--page-py, 3rem)) * -1)",
              top: 0,
              width: "calc(100% + 2 * var(--page-px, 2.5rem))",
              maxWidth: "none",
            }
          : isBottom
            ? {
                marginLeft: "calc(var(--page-px, 2.5rem) * -1)",
                marginRight: "calc(var(--page-px, 2.5rem) * -1)",
                marginBottom: "calc(var(--page-pb, 3rem) * -1)",
                marginTop: "auto",
                position: "relative",
                width: "calc(100% + 2 * var(--page-px, 2.5rem))",
                maxWidth: "none",
              }
            : {}),
      }}
    >
      {blocks.map((block) => (
        <RepeatedBlock key={block.id} block={block} margin={margin}>
          {(copy) => <PageBlock key={copy} page={page} block={block} interactive={interactive && copy === 0} slot={slot} />}
        </RepeatedBlock>
      ))}
    </div>
  );
}
