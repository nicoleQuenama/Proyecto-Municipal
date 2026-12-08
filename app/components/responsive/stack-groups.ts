import { stackOrder } from "./stack-order";
import type { StackNode } from "./stack-tree";
import type { Frame } from "./types";

/**
 * La estructura de una sección, deducida de los huecos que hay entre sus elementos (corte XY): una hoja es un elemento
 * (o un panel con lo que lleva dentro), «rows» son bandas una bajo otra y «cols» son bloques lado a lado.
 */
export type Group = { kind: "leaf"; node: StackNode } | { kind: "rows" | "cols"; items: Group[] };

/** Cuánto pueden solaparse dos elementos y aun así contarse como separados. */
const TOLERANCE = 6;

const startOf = (node: StackNode, axis: "x" | "y") => node.el[axis];
const endOf = (node: StackNode, axis: "x" | "y") => node.el[axis] + node.el[axis === "x" ? "width" : "height"];

/** Las bandas de un eje y el hueco más grande entre dos de ellas. */
interface Cut {
  bands: StackNode[][];
  widest: number;
}

/**
 * Entre filas solo se corta por los huecos que miden al menos esta parte del mayor (los pequeños son interlineado y se resuelven
 * al bajar de nivel); entre columnas vale cualquier hueco limpio, por angosto que sea el canal.
 */
const MAIN_GAP = 0.5;

/**
 * Para cortar por filas, su hueco debe superar con claridad al de las columnas: en una fila de tarjetas (imagen, línea y textos)
 * el hueco entre la línea y el texto casi iguala al canal entre tarjetas, y cortar por ahí mostraría primero todas las imágenes.
 */
const ROW_BIAS = 1;

/** Junta los nodos en bandas según los huecos de su proyección en un eje: entre dos bandas no hay nada que se cruce. */
function cut(nodes: StackNode[], axis: "x" | "y"): Cut {
  const sorted = [...nodes].sort((a, b) => startOf(a, axis) - startOf(b, axis));
  const bands: { nodes: StackNode[]; gap: number }[] = [];
  let end = -Infinity;
  for (const node of sorted) {
    const last = bands[bands.length - 1];
    if (last && startOf(node, axis) < end - TOLERANCE) {
      last.nodes.push(node);
      end = Math.max(end, endOf(node, axis));
    } else {
      bands.push({ nodes: [node], gap: last ? startOf(node, axis) - end : 0 });
      end = endOf(node, axis);
    }
  }
  const widest = Math.max(0, ...bands.map((band) => band.gap));
  const merged: StackNode[][] = [];
  bands.forEach((band, i) => {
    if (i > 0 && (axis === "x" || band.gap >= widest * MAIN_GAP)) merged.push(band.nodes);
    else if (i > 0) merged[merged.length - 1].push(...band.nodes);
    else merged.push(band.nodes);
  });
  return { bands: merged, widest };
}

const ALIGN = 8;

/** Dónde empieza cada columna de una banda (null si no se parte en columnas). */
function columnStarts(band: StackNode[]): number[] | null {
  const columns = cut(band, "x").bands;
  if (columns.length < 2) return null;
  return columns.map((nodes) => Math.min(...nodes.map((node) => startOf(node, "x"))));
}

/**
 * Bandas seguidas que se parten en las mismas columnas (la imagen y el texto de unas tarjetas en fila) son una sola:
 * si se cortaran entre sí, primero saldrían todas las imágenes y al final todos los textos.
 */
function joinAlignedBands(bands: StackNode[][]): StackNode[][] {
  const joined: StackNode[][] = [];
  let previous: number[] | null = null;
  for (const band of bands) {
    const starts = columnStarts(band);
    const same = starts && previous && starts.length === previous.length && starts.every((x, i) => Math.abs(x - previous![i]) <= ALIGN);
    if (same) joined[joined.length - 1] = [...joined[joined.length - 1], ...band];
    else joined.push(band);
    previous = starts;
  }
  return joined;
}

/**
 * Corta por el eje donde hay el hueco más grande (en una cuadrícula alineada, las columnas se separan más que las filas, así
 * que cada columna queda entera); lo que se cruza en los dos ejes va en orden de lectura.
 */
export function xyCut(nodes: StackNode[]): Group {
  if (nodes.length === 1) return { kind: "leaf", node: nodes[0] };

  const rows = { ...cut(nodes, "y") };
  rows.bands = joinAlignedBands(rows.bands);
  const cols = cut(nodes, "x");
  const byRows = rows.bands.length > 1;
  const byCols = cols.bands.length > 1;
  if (byRows && (!byCols || rows.widest >= cols.widest * ROW_BIAS)) return { kind: "rows", items: rows.bands.map(xyCut) };
  if (byCols) return { kind: "cols", items: cols.bands.map(xyCut) };

  const byEl = new Map(nodes.map((node) => [node.el, node]));
  return { kind: "rows", items: stackOrder(nodes.map((node) => node.el)).map((el) => ({ kind: "leaf" as const, node: byEl.get(el)! })) };
}

/** El rectángulo que ocupa un grupo en el diseño original. */
export function boundsOf(group: Group): Frame {
  if (group.kind === "leaf") {
    const { x, y, width, height } = group.node.el;
    return { x, y, width, height };
  }
  const all = group.items.map(boundsOf);
  const x = Math.min(...all.map((b) => b.x));
  const y = Math.min(...all.map((b) => b.y));
  return { x, y, width: Math.max(...all.map((b) => b.x + b.width)) - x, height: Math.max(...all.map((b) => b.y + b.height)) - y };
}

/** Un grupo compuesto (un panel con contenido, o varios elementos juntos): lo que se acomoda como tarjeta o columna. */
export const isComposite = (group: Group): boolean => group.kind !== "leaf" || group.node.children.length > 0;
