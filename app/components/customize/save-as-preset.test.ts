import { describe, expect, it } from "vitest";
import { buildPresetFromSelection } from "./save-as-preset";
import type { BlockInstance, ComponentDef, Page } from "../site/types";
import { INITIAL_STATE as INITIAL_TITLE } from "../title-editor/constants";

const page: Page = {
  id: "p1",
  name: "Inicio",
  slug: "inicio",
  isHome: true,
  title: { ...INITIAL_TITLE, text: "Inicio" },
  media: [],
  blocks: [],
};

const def: ComponentDef = {
  id: "c1",
  name: "Tarjeta",
  description: "desc",
  category: "cards",
  width: 400,
  height: 300,
  custom: true,
  links: { e1: { kind: "external", url: "https://example.com", newTab: true } },
  elements: [
    { id: "e1", kind: "rect", role: "none", x: 50, y: 40, width: 120, height: 60, fill: "#ccc", radius: 8, text: "", fontSize: 16, color: "#000", bold: false, align: "left", fontFamily: "", src: "" },
    { id: "e2", kind: "text", role: "text", x: 70, y: 120, width: 160, height: 30, fill: "transparent", radius: 0, text: "Hola", fontSize: 16, color: "#000", bold: false, align: "left", fontFamily: "", src: "" },
  ],
};

const block: BlockInstance = {
  id: "b1",
  componentId: "c1",
  elements: { e2: { text: "Editado", color: "#00A7D6" } },
};

describe("buildPresetFromSelection", () => {
  it("normaliza coordenadas y tamaño al guardar una selección parcial como componente", () => {
    const result = buildPresetFromSelection({
      name: "Solo texto",
      target: "component",
      page,
      block,
      def,
      selectedIds: ["e2"],
      resolve: () => undefined,
    });

    expect(result.codeKind).toBeUndefined();
    expect(result.width).toBe(160);
    expect(result.height).toBe(40);
    expect(result.elements).toHaveLength(1);
    expect(result.elements[0].x).toBe(0);
    expect(result.elements[0].y).toBe(0);
    expect(result.elements[0].text).toBe("Editado");
    expect(result.elements[0].color).toBe("#00A7D6");
  });

  it("guarda la sección completa como plantilla cuando no hay selección parcial", () => {
    const result = buildPresetFromSelection({
      name: "Mi plantilla",
      target: "template",
      page,
      block,
      def,
      selectedIds: [],
      resolve: () => undefined,
    });

    expect(result.codeKind).toBe("template");
    expect(result.templateFor).toBe("section");
    expect(result.width).toBe(400);
    expect(result.height).toBe(300);
    expect(result.elements).toHaveLength(2);
    expect(result.elements[1].text).toBe("Editado");
  });
});
