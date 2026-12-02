import type { CanvasElement, ElementKind } from "../site/types";

const CHAR_WIDTH = 0.55;
const LINE_HEIGHT = 1.3;

/** Alto aproximado que ocupa un texto al ancho dado (sin medir el navegador): líneas × tamaño de letra. */
export function textHeight(el: CanvasElement, width: number): number {
  if (el.text.trim() === "") return 0;
  const perLine = Math.max(1, Math.floor(width / (el.fontSize * CHAR_WIDTH)));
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
const photo = (el: CanvasElement, width: number): Fit => {
  if (el.width < PHOTO_MIN_WIDTH || el.width <= 0) return keepAspect(el, width);
  return { width, height: Math.round((el.height * width) / el.width) };
};

/** Textos y rectángulos llenan el ancho; el alto crece solo si el texto necesita más líneas. */
const fillWidth = (el: CanvasElement, width: number): Fit => ({
  width,
  height: Math.max(el.height, textHeight(el, width)),
});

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
