import type { BlockInstance, CanvasElement, ComponentDef } from "../site/types";
import type { Device } from "./devices";
import { isAdaptive } from "./devices";
import { visibleOn } from "./hidden-on";
import type { MenuConfig } from "./types";

/** Lo que mide la zona que se toca para abrir el menú, además del dibujo (px). */
export const BUTTON_PADDING = 12;
/** Separación del botón al borde derecho de la sección (px). */
export const BUTTON_EDGE = 8;

/** Orden de lectura: de arriba abajo y de izquierda a derecha. */
export const readingOrder = (a: CanvasElement, b: CanvasElement): number => a.y - b.y || a.x - b.x;

/** Un elemento puede ir en un menú si tiene algo que mostrar: un texto o un ícono. */
const fitsInMenu = (element: CanvasElement): boolean => !element.hidden && (element.kind === "icon" || element.text.trim() !== "");

/** El menú de partida: los textos con enlace, botones y buscador van dentro; el resto (marca, logo) se queda visible. */
export function defaultMenu(def: ComponentDef): MenuConfig {
  const isNav =
    def.category === "navigation" ||
    def.id.toLowerCase().includes("navbar") ||
    def.id.toLowerCase().includes("nav") ||
    def.id.toLowerCase().includes("encabezado") ||
    def.name.toLowerCase().includes("navegaci") ||
    def.name.toLowerCase().includes("header") ||
    def.name.toLowerCase().includes("encabezado");

  const items = def.elements.filter((element) => {
    if (!fitsInMenu(element)) return false;
    if (element.role === "heading") return false;
    if (element.x < 120 && (element.kind === "rect" || element.kind === "image" || element.kind === "icon" || element.kind === "ellipse" || element.role === "image") && !element.text?.trim()) return false;
    if (isNav) {
      return (
        element.role === "link" ||
        element.role === "button" ||
        element.control?.name === "search-trigger" ||
        element.text?.toLowerCase().includes("buscar") ||
        element.text?.includes("⌕") ||
        def.links?.[element.id] !== undefined ||
        (element.kind === "text" && element.text.trim().length > 0 && element.x > 140)
      );
    }
    return def.links?.[element.id] !== undefined || element.role === "link";
  });

  return {
    itemIds: items.sort(readingOrder).map((element) => element.id),
    panel: "right",
    icon: "menu",
    iconSize: 28,
  };
}

/** ¿Está `inner` dentro de `outer` (con un par de píxeles de tolerancia)? */
const within = (inner: CanvasElement, outer: CanvasElement): boolean =>
  inner.x >= outer.x - 2 && inner.y >= outer.y - 2 && inner.x + inner.width <= outer.x + outer.width + 2 && inner.y + inner.height <= outer.y + outer.height + 2;

/** Un rectángulo vacío y pequeño bajo un elemento del menú (el fondo de un botón) se va con él; si no, quedaría suelto en la cabecera. */
const isCompanion = (element: CanvasElement, items: CanvasElement[], def: ComponentDef): boolean =>
  element.kind === "rect" && element.text.trim() === "" && element.width < def.width / 2 && items.some((item) => within(item, element));

/** Separa la sección: lo que va dentro del menú (en orden de lectura) y lo que se queda en la cabecera. */
export function menuSplit(def: ComponentDef, config: MenuConfig): { rest: ComponentDef; items: CanvasElement[] } {
  const inMenu = new Set(config.itemIds);
  const items = def.elements.filter((element) => inMenu.has(element.id) && fitsInMenu(element)).sort(readingOrder);
  const gone = new Set(items.map((element) => element.id));
  for (const element of def.elements) if (isCompanion(element, items, def)) gone.add(element.id);
  return { items, rest: { ...def, elements: def.elements.filter((element) => !gone.has(element.id)) } };
}

export interface MenuSetup {
  config: MenuConfig;
  items: CanvasElement[];
}

/** El menú de una sección en un dispositivo; `null` si ahí no se adapta con «Menú». */
export function menuSetup(formatted: ComponentDef, block: BlockInstance, device: Device): MenuSetup | null {
  if (isAdaptive(device) && block.responsive?.[device]) return null;
  if (block.adapt?.[device] !== "menu") return null;
  const shown = { ...formatted, elements: visibleOn(formatted.elements, device) };
  // Un menú guardado antes de que existieran todas las opciones puede venir incompleto: sin este merge,
  // `iconSize` falta y el botón acaba con `top: NaN`. Los valores guardados mandan, los demás son los de fábrica.
  const config: MenuConfig = { ...defaultMenu(shown), ...block.menu };
  return { config, items: menuSplit(shown, config).items };
}

/** Dónde queda el botón: a la derecha, centrado con el elemento más alto de la fila superior de la sección ya adaptada. */
export function menuButtonFrame(view: ComponentDef, config: MenuConfig): { top: number; right: number; size: number } {
  const iconSize = Number.isFinite(config.iconSize) ? config.iconSize : 28;
  const size = iconSize + 2 * BUTTON_PADDING;
  const first = view.elements.filter((element) => !element.hidden).sort(readingOrder)[0];
  const center = first && Number.isFinite(first.y) && Number.isFinite(first.height)
    ? first.y + first.height / 2
    : BUTTON_EDGE + size / 2;
  return { top: Math.max(0, Math.round(center - size / 2)), right: BUTTON_EDGE, size };
}

/** Marca o desmarca un elemento del menú. */
export function toggleItem(config: MenuConfig, elementId: string, inside: boolean): string[] {
  const rest = config.itemIds.filter((id) => id !== elementId);
  return inside ? [...rest, elementId] : rest;
}
