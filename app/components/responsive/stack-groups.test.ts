import { describe, expect, it } from "vitest";
import type { CanvasElement, ComponentDef } from "../site/types";
import { keepInside } from "./keep-inside";
import { menuSplit } from "./menu-model";
import { stackLayout } from "./stack-layout";

const el = (id: string, over: Partial<CanvasElement>): CanvasElement => ({
  id, kind: "text", role: "none", x: 0, y: 0, width: 100, height: 20, fill: "#fff", radius: 0,
  text: id, fontSize: 12, color: "#000", bold: false, align: "left", fontFamily: "", src: "", ...over,
});
const section = (width: number, height: number, elements: CanvasElement[]): ComponentDef => ({
  id: "c", name: "S", description: "", category: "hero" as ComponentDef["category"], width, height, elements, links: {}, custom: true,
});
const byId = (def: ComponentDef, id: string) => def.elements.find((e) => e.id === id)!;

describe("apilado por estructura", () => {
  it("tarjetas sin panel (imagen, línea y textos) salen imagen-texto, imagen-texto, no todas las imágenes primero", () => {
    const parts = [0, 1, 2].flatMap((i) => [
      el(`img${i}`, { kind: "image", text: "", x: 20 + i * 330, y: 116, width: 316, height: 170 }),
      el(`line${i}`, { kind: "rect", text: "", x: 20 + i * 330, y: 286, width: 316, height: 3 }),
      el(`k${i}`, { x: 20 + i * 330, y: 304, width: 316, height: 14 }),
      el(`t${i}`, { x: 20 + i * 330, y: 326, width: 316, height: 44 }),
    ]);
    const head = [el("title", { x: 20, y: 58, width: 760, height: 36 })];
    const out = stackLayout(section(1000, 400, [...head, ...parts]), 358);
    const order = [...out.elements].sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.id);
    expect(order).toEqual(["title", ...parts.map((e) => e.id)]);
  });

  it("cada columna de enlaces queda entera, una tras otra, no intercalada con las demás", () => {
    const columns = [0, 1, 2].flatMap((c) => [0, 1, 2].map((r) => el(`c${c}r${r}`, { x: 20 + c * 210, y: 20 + r * 22, width: 192 })));
    const out = stackLayout(section(660, 100, columns), 300);
    const order = [...out.elements].sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.id);
    expect(order).toEqual(columns.map((e) => e.id));
  });

  it("las tarjetas parecidas se reparten en rejilla en tablet y en una columna en móvil", () => {
    const cards = [0, 1, 2, 3].flatMap((i) => [
      el(`card${i}`, { kind: "rect", text: "", x: 20 + i * 240, y: 20, width: 220, height: 160 }),
      el(`t${i}`, { x: 36 + i * 240, y: 40, width: 190, height: 24 }),
    ]);
    const def = section(1000, 200, cards);
    const tablet = stackLayout(def, 672);
    const mobile = stackLayout(def, 300);
    expect(new Set([0, 1, 2, 3].map((i) => byId(tablet, `card${i}`).y)).size).toBe(2);
    expect(new Set([0, 1, 2, 3].map((i) => byId(mobile, `card${i}`).y)).size).toBe(4);
    for (const e of tablet.elements) expect(e.x + e.width).toBeLessThanOrEqual(672);
  });

  it("un logo ancho y bajo conserva su tamaño en lugar de estirarse", () => {
    const def = section(800, 200, [el("logo", { kind: "image", x: 20, y: 20, width: 180, height: 42 }), el("t", { x: 20, y: 100, width: 300 })]);
    expect(byId(stackLayout(def, 300), "logo").width).toBe(180);
  });
});

describe("keepInside", () => {
  it("mete en la sección lo que se sale por un lado y alarga la sección hasta su contenido", () => {
    const out = keepInside(section(300, 100, [el("a", { x: 280, y: 90, width: 40, height: 30 }), el("b", { x: 0, y: 0, width: 400 })]));
    expect(byId(out, "a")).toMatchObject({ x: 260, width: 40 });
    expect(byId(out, "b").width).toBe(300);
    expect(out.height).toBe(120);
  });

  it("devuelve la misma sección si todo cabe", () => {
    const def = section(300, 100, [el("a", { x: 10, y: 10 })]);
    expect(keepInside(def)).toBe(def);
  });
});

describe("menú", () => {
  it("el rectángulo vacío que hace de botón se va con su texto y no queda suelto en la cabecera", () => {
    const def = section(1000, 88, [
      el("bar", { kind: "rect", text: "", width: 1000, height: 88 }),
      el("btn", { kind: "rect", text: "", x: 950, y: 25, width: 40, height: 40 }),
      el("lupa", { x: 956, y: 29, width: 28, height: 20, text: "⌕" }),
    ]);
    const { rest, items } = menuSplit(def, { itemIds: ["lupa"], panel: "right", icon: "menu", iconSize: 28 });
    expect(items.map((e) => e.id)).toEqual(["lupa"]);
    expect(rest.elements.map((e) => e.id)).toEqual(["bar"]);
  });
});
