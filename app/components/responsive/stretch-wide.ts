import type { ComponentDef } from "../site/types";

/**
 * Una tarjeta de una lista repetida, más angosta que su casilla: se ensancha entera (cada elemento en proporción), de modo
 * que conserva sus márgenes interiores y sus fotos a sangre, en vez de rehacerse y quedar con el texto pegado al borde.
 */
export function stretchWide(def: ComponentDef, available: number): ComponentDef {
  const factor = available / def.width;
  const elements = def.elements.map((el) => ({ ...el, x: Math.round(el.x * factor), width: Math.round(el.width * factor) }));
  return { ...def, width: available, elements };
}
