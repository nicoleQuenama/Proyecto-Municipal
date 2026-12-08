import type { ComponentDef } from "../site/types";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * La red de seguridad de toda adaptación automática: ningún elemento sale de su sección por los lados y la sección
 * llega hasta donde llega su contenido. Así, cualquier componente (también los que se añadan después) se ve completo
 * aunque su estructura no la entienda ninguna estrategia.
 */
export function keepInside(def: ComponentDef): ComponentDef {
  let bottom = def.height;
  let changed = false;
  const elements = def.elements.map((element) => {
    if (element.hidden) return element;
    const width = Math.min(element.width, def.width);
    const x = clamp(element.x, 0, def.width - width);
    bottom = Math.max(bottom, element.y + element.height);
    if (width === element.width && x === element.x) return element;
    changed = true;
    return { ...element, x, width };
  });
  const height = Math.ceil(bottom);
  if (!changed && height === def.height) return def;
  return { ...def, elements, height };
}
