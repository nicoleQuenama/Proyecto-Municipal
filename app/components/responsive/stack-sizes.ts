import type { CanvasElement, ElementKind } from "../site/types";

const CHAR_WIDTH = 0.55;
/** Las letras en negrita y las de serif son más anchas: se calculan con más margen para que el texto no se corte. */
const WIDE_CHAR_WIDTH = 0.58;
const LINE_HEIGHT = 1.3;

/** Alto aproximado que ocupa un texto al ancho dado (sin medir el navegador): líneas × tamaño de letra. */
export function textHeight(el: CanvasElement, width: number): number {
  if (el.text.trim() === "") return 0;
  const perLine = Math.max(1, Math.floor(width / (el.fontSize * (el.bold ? WIDE_CHAR_WIDTH : CHAR_WIDTH))));
  const lines = el.text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
  return Math.ceil(lines * el.fontSize * LINE_HEIGHT);
}

export interface Fit {
  width: number;
  height: number;
}

/** Imágenes, videos y elipses conservan su proporción; no se estiran más allá de su tamaño original. */
const keepAspect = (el: CanvasElement, width: number): Fit => {
  const w = Math.min(el.width, width);
  return { width: w, height: Math.round((el.height * w) / el.width) };
};

/** Una foto o ilustración (no un logo ni un ícono) ocupa todo el ancho disponible: en una tarjeta apilada no queda chica y descentrada. */
const PHOTO_MIN_WIDTH = 120;
/** Un logo o una franja es ancho pero bajo: conserva su tamaño en vez de estirarse. */
const PHOTO_MIN_HEIGHT = 80;
/** Un escudo o logo vertical (alto, no muy ancho) se agranda hasta este alto: a su tamaño de escritorio queda diminuto en una tarjeta de móvil. */
const LOGO_HEIGHT = 112;
const isPortraitLogo = (el: CanvasElement) => el.kind === "image" && el.height >= 60 && el.height > el.width * 1.2 && el.width < PHOTO_MIN_WIDTH;
const logoFit = (el: CanvasElement, width: number): Fit => {
  const w = Math.min(Math.round((el.width * LOGO_HEIGHT) / el.height), width);
  return { width: w, height: Math.round((el.height * w) / el.width) };
};
const photo = (el: CanvasElement, width: number): Fit => {
  if (isPortraitLogo(el)) return logoFit(el, width);
  if (el.width < PHOTO_MIN_WIDTH || el.height < PHOTO_MIN_HEIGHT) return keepAspect(el, width);
  return { width, height: Math.round((el.height * width) / el.width) };
};

/** Textos y rectángulos llenan el ancho; el alto crece solo si el texto necesita más líneas. */
const fillWidth = (el: CanvasElement, width: number): Fit => ({
  width,
  height: isPlainText(el) ? Math.max(Math.ceil(el.fontSize * LINE_HEIGHT), textHeight(el, width)) : Math.max(el.height, textHeight(el, width)),
});

/** Un texto suelto (sin fondo propio) ocupa lo que su contenido necesita: la caja alta del diseño de escritorio dejaba huecos enormes en el móvil. */
const isPlainText = (el: CanvasElement) => el.kind === "text" && el.text.trim() !== "";

/** Cómo se dimensiona cada tipo de elemento al apilarse en el ancho disponible. */
export const FIT: Record<ElementKind, (el: CanvasElement, width: number) => Fit> = {
  rect: (el, width) => {
    // Barras decorativas verticales delgadas (ancho <= 12px sin texto): no expandir a 100% ni crear bloques gigantes
    if (el.width <= 12 && !el.text?.trim()) {
      return { width: Math.min(el.width, width), height: 0 };
    }
    // Divisores horizontales delgados (alto <= 12px sin texto)
    if (el.height <= 12 && !el.text?.trim()) {
      return { width, height: el.height };
    }
    return el.width <= 64 && el.height <= 64 && !el.text?.trim()
      ? keepAspect(el, width)
      : fillWidth(el, width);
  },
  text: fillWidth,
  image: photo,
  video: keepAspect,
  ellipse: keepAspect,
  triangle: keepAspect,
  line: keepAspect,
  icon: keepAspect,
};
