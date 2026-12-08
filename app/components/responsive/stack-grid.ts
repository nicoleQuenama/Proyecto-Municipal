import { boundsOf, isComposite, type Group } from "./stack-groups";

/** Espacio entre las celdas de una rejilla. */
export const CELL_GAP = 16;
/** Ancho mínimo y máximo que se le da a una celda al decidir cuántas caben en una fila. */
const CELL = { min: 140, max: 280 };
/** Las celdas se consideran «del mismo tipo» (tarjetas, columnas de enlaces…) si la más ancha no pasa de esta proporción de la más angosta. */
const SIMILAR = 1.6;

/** Las columnas de solo texto (listas de enlaces) caben en celdas más angostas que las tarjetas. */
const TEXT_CELL = 150;
/** Menos columnas de texto que esto son el contenido de tarjetas (no un pie de enlaces) y se apilan. */
const TEXT_MIN_ITEMS = 4;

const leavesOf = (group: Group): Group[] => (group.kind === "leaf" ? [group] : group.items.flatMap(leavesOf));
export const onlyText = (group: Group) => leavesOf(group).every((leaf) => leaf.kind === "leaf" && leaf.node.children.length === 0 && leaf.node.el.kind === "text");

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Cuántas columnas caben en el ancho: solo las piezas compuestas y parecidas entre sí (tarjetas, columnas de un pie) se
 * ponen lado a lado; elementos sueltos o muy distintos (texto + imagen, una fila de botones) van uno bajo otro.
 */
export function gridColumns(items: Group[], width: number): number {
  if (items.length < 2 || !items.every(isComposite)) return 1;
  const widths = items.map((item) => boundsOf(item).width);
  if (Math.max(...widths) > SIMILAR * Math.min(...widths)) return 1;
  const cell = items.length >= TEXT_MIN_ITEMS && items.every(onlyText) ? TEXT_CELL : clamp(Math.max(...widths), CELL.min, CELL.max);
  return clamp(Math.floor((width + CELL_GAP) / (cell + CELL_GAP)), 1, items.length);
}

/** Un pie típico: una columna de marca (logo y descripción) seguida de columnas de solo enlaces. La marca va aparte, a todo el ancho. */
export function splitLead(items: Group[]): { lead?: Group; rest: Group[] } {
  const [first, ...rest] = items;
  return items.length > 2 && !onlyText(first) && rest.every(onlyText) ? { lead: first, rest } : { rest: items };
}

interface GridPlacement {
  /** Coloca un elemento del grupo en su celda y devuelve el alto que ocupa. */
  place: (item: Group, x: number, y: number, width: number) => number;
  /** Estira un elemento hasta el alto de su fila (las tarjetas de una fila quedan iguales). */
  stretch: (item: Group, height: number) => void;
}

/** Reparte los elementos en `columns` columnas iguales, fila por fila; devuelve el alto total. */
export function placeGrid(items: Group[], columns: number, x: number, y: number, width: number, { place, stretch }: GridPlacement): number {
  const cell = Math.floor((width - (columns - 1) * CELL_GAP) / columns);
  let cursor = y;
  for (let start = 0; start < items.length; start += columns) {
    const row = items.slice(start, start + columns);
    const heights = row.map((item, i) => place(item, x + i * (cell + CELL_GAP), cursor, cell));
    const tallest = Math.max(...heights);
    row.forEach((item) => stretch(item, tallest));
    cursor += tallest + (start + columns < items.length ? CELL_GAP : 0);
  }
  return cursor - y;
}
