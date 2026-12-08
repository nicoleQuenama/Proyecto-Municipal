import type { BlockInstance, ComponentDef } from "../site/types";
import { autoLayout } from "./auto-layout";
import { defaultMenu, menuSplit } from "./menu-model";
import { stackLayout } from "./stack-layout";
import type { AutoStrategy } from "./types";

const LOGO = { maxHeight: 36, maxWidth: 130, gap: 12, left: 16 };
const isLogo = (el: ComponentDef["elements"][number]) =>
  el.x < 240 && (el.kind === "image" || el.role === "image") && !el.text?.trim() && el.width / el.height > 0;

/** Las imágenes de la izquierda (logos) en fila: alto de hasta 36 px, ancho de hasta 130, respetando su proporción. */
function placeLogos(def: ComponentDef, barHeight: number): Map<string, { x: number; y: number; width: number; height: number }> {
  const out = new Map<string, { x: number; y: number; width: number; height: number }>();
  let cursor = LOGO.left;
  for (const el of def.elements.filter(isLogo).sort((a, b) => a.x - b.x)) {
    const scale = Math.min(LOGO.maxHeight / el.height, LOGO.maxWidth / el.width);
    const width = Math.round(el.width * scale);
    const height = Math.round(el.height * scale);
    out.set(el.id, { x: cursor, y: Math.round((barHeight - height) / 2), width, height });
    cursor += width + LOGO.gap;
  }
  return out;
}

/** Ajusta la cabecera en modo menú: barra compacta horizontal de 64px con marca y botón. */
export function navbarMenuLayout(def: ComponentDef, available: number): ComponentDef {
  const isNav =
    def.category === "navigation" ||
    def.id.toLowerCase().includes("navbar") ||
    def.id.toLowerCase().includes("nav") ||
    def.id.toLowerCase().includes("encabezado") ||
    def.name.toLowerCase().includes("navegaci") ||
    def.name.toLowerCase().includes("header") ||
    def.name.toLowerCase().includes("encabezado");

  if (!isNav) {
    return stackLayout(def, available);
  }

  const height = 64;
  const logos = placeLogos(def, height);
  const elements = def.elements.map((el) => {
    // Fondo de la cabecera que llena el ancho disponible
    if (el.kind === "rect" && !el.text?.trim() && el.x === 0 && el.y === 0 && el.width >= def.width * 0.8) {
      return { ...el, x: 0, y: 0, width: available, height };
    }
    // Logos de la marca: de buen tamaño (alto 36 como máximo), uno tras otro y sin deformarse.
    const logo = logos.get(el.id);
    if (logo) return { ...el, ...logo };
    // Título de la marca
    if (el.role === "heading" || el.kind === "text") {
      const hasLogo = def.elements.some(
        (other) =>
          other.id !== el.id &&
          other.x < el.x &&
          (other.kind === "rect" || other.kind === "image" || other.kind === "icon" || other.kind === "ellipse" || other.role === "image") &&
          !other.text?.trim(),
      );
      const left = hasLogo ? 64 : 16;
      const maxW = Math.max(120, available - left - 60);
      const textH = Math.min(el.height, 28);
      return {
        ...el,
        x: left,
        y: Math.round((height - textH) / 2),
        width: Math.min(el.width, maxW),
        height: textH,
        fontSize: Math.min(el.fontSize, available < 400 ? 15 : 17),
      };
    }
    return { ...el, y: Math.min(el.y, height - el.height) };
  });

  return { ...def, width: available, height, elements };
}

/** Cada estrategia automática es una función de la sección y el ancho disponible. Una nueva es una entrada nueva. */
export const STRATEGIES: Record<AutoStrategy, (def: ComponentDef, available: number, block: BlockInstance) => ComponentDef> = {
  scale: autoLayout,
  // Una sección con fondo propio (a todo lo ancho) lleva su contenido separado de los bordes.
  stack: (def, available, block) => stackLayout(def, available, block.box?.backdrop || block.box?.span === "screen" ? 16 : 0),
  // Lo que va al menú sale de la sección; la cabecera se organiza limpia y horizontal.
  menu: (def, available, block) => navbarMenuLayout(menuSplit(def, block.menu ?? defaultMenu(def)).rest, available),
};

/** Con al menos tantos elementos visibles, una sección ancha se apila; con menos es «una sola pieza» y se escala. */
export const MIN_ELEMENTS_TO_STACK = 2;

/** La estrategia inteligente: apilar una sección ancha con varios elementos; escalar una pieza sola; cabeceras usan menú en tablet/móvil. */
export function smartStrategy(def: ComponentDef, available: number): AutoStrategy {
  const isNav =
    (def.category === "navigation" ||
      def.id.toLowerCase().includes("navbar") ||
      def.id.toLowerCase().includes("nav") ||
      def.id.toLowerCase().includes("header") ||
      def.id.toLowerCase().includes("encabezado") ||
      def.name.toLowerCase().includes("cabecera") ||
      def.name.toLowerCase().includes("encabezado") ||
      def.name.toLowerCase().includes("navegaci")) &&
    !def.id.toLowerCase().includes("footer") &&
    !def.name.toLowerCase().includes("pie");

  // Las cabeceras institucionales en pantallas menores a 1024px (tablets y móviles) usan menú hamburguesa
  if (isNav && available < 1024) {
    return "menu";
  }

  const visible = def.elements.filter((element) => !element.hidden).length;
  return def.width > available && visible >= MIN_ELEMENTS_TO_STACK ? "stack" : "scale";
}
