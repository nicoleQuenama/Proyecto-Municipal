import { isBackdrop } from "../canvas-editing/backdrop";
import type { ComponentDef } from "../site/types";
import type { MenuConfig } from "./types";

const NO_FILL = new Set(["", "transparent", "none"]);
const LIGHT = "#ffffff";
const DARK = "#0f172a";
/** Contraste mínimo (WCAG, texto grande) por debajo del cual se cambia el color del texto. */
const MIN_CONTRAST = 3;

/** Los canales 0–255 de un color `#rgb` o `#rrggbb`; `null` si es otra cosa (rgba, variable, degradado…). */
function channels(color: string): [number, number, number] | null {
  // `var(--nombre, #00A7D6)`: sin conocer la variable, vale su valor de respaldo.
  const plain = /^var\(\s*--[\w-]+\s*,\s*(#[0-9a-f]{3,6})\s*\)$/i.exec(color.trim())?.[1] ?? color;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(plain.trim())?.[1];
  if (!hex) return null;
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

function luminance([r, g, b]: [number, number, number]): number {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

/** La razón de contraste entre dos colores; `null` si alguno no se puede leer. */
export function contrast(a: string, b: string): number | null {
  const [ca, cb] = [channels(a), channels(b)];
  if (!ca || !cb) return null;
  const [high, low] = [luminance(ca), luminance(cb)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

import { SECTION_KEY } from "../site/types";

/** El fondo del panel: el elegido, el del rectángulo que cubre la sección (lo que se ve), el de la sección o blanco. */
export function panelBackground(view: ComponentDef, config: MenuConfig, sectionBackground?: string): string {
  if (config.panelBackground) return config.panelBackground;
  const size = { width: view.width, height: view.height };
  const backdrop = view.elements.find((e) => e.kind === "rect" && !e.hidden && !NO_FILL.has(e.fill) && isBackdrop(e, size));
  if (backdrop?.fill) return backdrop.fill;
  if (sectionBackground) return sectionBackground;

  const gradientRect = view.elements.find((e) => e.kind === "rect" && !e.hidden && e.fill?.includes("gradient"));
  if (gradientRect?.fill) return gradientRect.fill;

  const classes = view.styles?.[SECTION_KEY]?.classes || "";
  if (/bg-(slate|zinc|neutral|gray|stone)-(700|800|900|950)/.test(classes)) {
    return "#1e293b";
  }
  return LIGHT;
}

/** El color del texto: el elegido; si no, el del elemento, salvo que no se lea sobre el fondo (entonces claro u oscuro). */
export function panelText(background: string, preferred: string, chosen?: string): string {
  // Lo elegido solo vale si se lee sobre el fondo; si no (blanco sobre blanco), se calcula uno que sí.
  if (chosen && (contrast(background, chosen) ?? Infinity) >= MIN_CONTRAST) return chosen;
  if (
    background?.includes("gradient") ||
    background?.includes("celeste") ||
    background?.includes("primario") ||
    background?.includes("marino") ||
    background?.includes("slate")
  ) {
    return LIGHT;
  }
  const ratio = contrast(background, preferred);
  if (ratio === null || ratio >= MIN_CONTRAST) return preferred;
  const bg = channels(background);
  return bg && luminance(bg) < 0.4 ? LIGHT : DARK;
}
