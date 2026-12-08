import { FIT } from "./stack-sizes";
import { boundsOf, xyCut, type Group } from "./stack-groups";
import { gridColumns, placeGrid, splitLead } from "./stack-grid";
import type { StackNode } from "./stack-tree";
import type { Frame } from "./types";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Espacio entre dos bloques seguidos: el que tenían originalmente, entre 8 y 32 px. */
const GAP = { min: 8, max: 32, fallback: 16 };
const PANEL_PADDING_MAX = 24;

type Out = Map<string, Frame>;

const gapBetween = (prev: Group, next: Group) => {
  const before = boundsOf(prev);
  const original = boundsOf(next).y - (before.y + before.height);
  return original > 0 ? clamp(original, GAP.min, GAP.max) : GAP.fallback;
};

/** El relleno de un panel: lo que separaba a sus contenidos de su borde. */
function panelPadding(node: StackNode) {
  const left = Math.min(...node.children.map((c) => c.el.x)) - node.el.x;
  const top = Math.min(...node.children.map((c) => c.el.y)) - node.el.y;
  return { x: clamp(left, 0, PANEL_PADDING_MAX), y: clamp(top, 0, PANEL_PADDING_MAX) };
}

/** Lo que mide un botón según su texto: el texto más 20 px a cada lado (así no queda un botón enorme con una palabra). */
const labelWidth = (node: StackNode): number => {
  const label = node.children.map((child) => child.el).filter((el) => el.text?.trim()).sort((a, b) => b.text.length - a.text.length)[0];
  return label ? Math.ceil(label.text.length * label.fontSize * (label.bold ? 0.62 : 0.56)) + 40 : Infinity;
};

const BUTTON = { maxHeight: 64, maxWidth: 300 };
const isButton = (node: StackNode) => node.children.length > 0 && node.el.height <= BUTTON.maxHeight && node.el.width <= BUTTON.maxWidth;

/** Un elemento suelto sin alto (una barra decorativa) no ocupa sitio en la columna. */
const takesNoSpace = (group: Group, width: number) =>
  group.kind === "leaf" && group.node.children.length === 0 && FIT[group.node.el.kind](group.node.el, width).height === 0;

/** Coloca un nodo (y lo que lleva dentro, si es un panel) en la columna; devuelve el alto que ocupa. */
function placeNode(node: StackNode, x: number, y: number, available: number, out: Out): number {
  // Un botón (panel bajo y angosto con su texto) conserva su ancho: estirado a toda la pantalla no tiene sentido.
  const width = isButton(node) ? Math.min(node.el.width, available, labelWidth(node)) : available;
  if (node.children.length === 0) {
    const fit = FIT[node.el.kind](node.el, width);
    out.set(node.el.id, { x: x + Math.round((width - fit.width) / 2), y, ...fit });
    return fit.height;
  }
  const pad = panelPadding(node);
  const inner = layoutColumn(node.children, x + pad.x, y + pad.y, width - 2 * pad.x, out);
  const height = inner + 2 * pad.y;
  out.set(node.el.id, { x, y, width, height });
  return height;
}

/** Bloques uno bajo otro, a todo el ancho de la columna. */
function placeRows(items: Group[], x: number, y: number, width: number, out: Out): number {
  let cursor = y;
  let previous: Group | undefined;
  for (const item of items) {
    if (takesNoSpace(item, width)) {
      placeGroup(item, x, cursor, width, out);
      continue;
    }
    if (previous) cursor += gapBetween(previous, item);
    cursor += placeGroup(item, x, cursor, width, out);
    previous = item;
  }
  return cursor - y;
}

/** Las tarjetas de una fila quedan del mismo alto: la que es un panel se estira. */
function stretch(item: Group, height: number, out: Out) {
  if (item.kind !== "leaf") return;
  const frame = out.get(item.node.el.id);
  if (frame && item.node.children.length > 0) out.set(item.node.el.id, { ...frame, height });
}

/** Un campo y sus botones (buscador + «ir») se quedan en la misma fila: el campo toma lo que sobra y los botones, su ancho. */
const INLINE = { maxHeight: 72, compactWidth: 120, gap: 8 };
function inlineRow(items: Group[]): number | null {
  if (items.length < 2 || items.length > 3) return null;
  const boxes = items.map(boundsOf);
  if (boxes.some((b) => b.height > INLINE.maxHeight)) return null;
  const flexible = boxes.findIndex((b) => b.width > INLINE.compactWidth);
  const compact = boxes.every((b, i) => i === flexible || b.width <= INLINE.compactWidth);
  return flexible >= 0 && compact ? flexible : null;
}

function placeInline(items: Group[], flexible: number, x: number, y: number, width: number, out: Out): number {
  const natural = items.map((item, i) => (i === flexible ? 0 : boundsOf(item).width));
  const room = width - natural.reduce((a, b) => a + b, 0) - INLINE.gap * (items.length - 1);
  let cursor = x;
  const heights = items.map((item, i) => {
    const w = i === flexible ? Math.max(room, INLINE.compactWidth) : natural[i];
    const h = placeGroup(item, cursor, y, w, out);
    cursor += w + INLINE.gap;
    return h;
  });
  const tallest = Math.max(...heights);
  items.forEach((item) => stretch(item, tallest, out));
  return tallest;
}

function placeGroup(group: Group, x: number, y: number, width: number, out: Out): number {
  if (group.kind === "leaf") return placeNode(group.node, x, y, width, out);
  if (group.kind === "rows") return placeRows(group.items, x, y, width, out);
  // Una columna más ancha que la pantalla (el título de una cabecera) no puede ir al lado de otra: todo en fila.
  if (group.items.some((item) => boundsOf(item).width > width)) return placeRows(group.items, x, y, width, out);
  const inline = inlineRow(group.items);
  if (inline !== null) return placeInline(group.items, inline, x, y, width, out);
  const { lead, rest } = splitLead(group.items);
  const columns = gridColumns(rest, width);
  if (columns === 1) return placeRows(group.items, x, y, width, out);
  const head = lead ? placeGroup(lead, x, y, width, out) + gapBetween(lead, rest[0]) : 0;
  const body = placeGrid(rest, columns, x, y + head, width, {
    place: (item, cx, cy, cw) => placeGroup(item, cx, cy, cw, out),
    stretch: (item, height) => stretch(item, height, out),
  });
  return head + body;
}

/**
 * Pone los nodos en una sola columna a todo el ancho: deduce filas y columnas por los huecos entre elementos, apila las
 * filas y reparte en rejilla las piezas parecidas (tarjetas, columnas de enlaces) según el ancho. Devuelve el alto total.
 */
export function layoutColumn(nodes: StackNode[], x: number, y: number, width: number, out: Out): number {
  return placeGroup(xyCut(nodes), x, y, width, out);
}
