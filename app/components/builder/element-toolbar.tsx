"use client";

import { useState, type ReactNode } from "react";
import type { CanvasElement, ElementKind } from "../site/types";
import { IconGlyph } from "../icons/icon-glyph";
import { EllipseIcon, ImageIcon, RectangleIcon, TextIcon, VideoIcon } from "../viewport/icons";

interface ToolItem {
  id: string;
  kind: ElementKind;
  category: "frames" | "shapes" | "text" | "media";
  label: string;
  desc: string;
  badge?: string;
  icon: ReactNode;
  overrides?: Partial<CanvasElement>;
}

const TOOLS: ToolItem[] = [
  // Marcos de imagen institucionales
  {
    id: "frame-circle",
    kind: "ellipse",
    category: "frames",
    label: "Marco Circular",
    desc: "Avatar o foto redonda con recorte",
    badge: "Marco",
    icon: (
      <div className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-dashed border-[#00A7D6] bg-[#E6F6FB] text-[#00A7D6]">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      </div>
    ),
    overrides: { width: 130, height: 130, fill: "#E6F6FB", role: "image", frame: true },
  },
  {
    id: "frame-rect",
    kind: "rect",
    category: "frames",
    label: "Marco Rectangular",
    desc: "Foto de tarjeta con bordes curvos",
    badge: "Marco",
    icon: (
      <div className="flex h-7 w-8 items-center justify-center rounded-lg border-2 border-dashed border-[#00A7D6] bg-[#E6F6FB] text-[#00A7D6]">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      </div>
    ),
    overrides: { width: 260, height: 160, radius: 12, fill: "#E6F6FB", role: "image", frame: true },
  },
  {
    id: "frame-square",
    kind: "rect",
    category: "frames",
    label: "Marco Cuadrado",
    desc: "Miniatura o foto cuadrada 1:1",
    badge: "Marco",
    icon: (
      <div className="flex h-7 w-7 items-center justify-center rounded-md border-2 border-dashed border-[#00A7D6] bg-[#E6F6FB] text-[#00A7D6]">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="4" y="4" width="16" height="16" rx="2" />
        </svg>
      </div>
    ),
    overrides: { width: 140, height: 140, radius: 16, fill: "#E6F6FB", role: "image", frame: true },
  },

  // Formas básicas
  {
    id: "shape-card",
    kind: "rect",
    category: "shapes",
    label: "Tarjeta Base",
    desc: "Superficie blanca con borde institucional",
    badge: "Tarjeta",
    icon: (
      <div className="flex h-7 w-8 items-center justify-center rounded-md border border-line bg-panel text-ink shadow-2xs">
        <RectangleIcon />
      </div>
    ),
    overrides: { width: 300, height: 200, fill: "#FFFFFF", radius: 12, role: "container" },
  },
  {
    id: "shape-container",
    kind: "rect",
    category: "shapes",
    label: "Caja Contenedor",
    desc: "Fondo gris suave para agrupar elementos",
    icon: <RectangleIcon />,
    overrides: { width: 320, height: 180, fill: "#F8FAFC", radius: 12, role: "container" },
  },
  {
    id: "shape-rect",
    kind: "rect",
    category: "shapes",
    label: "Rectángulo",
    desc: "Figura institucional celeste",
    icon: <RectangleIcon />,
    overrides: { width: 140, height: 80, fill: "#00A7D6", radius: 8 },
  },
  {
    id: "shape-ellipse",
    kind: "ellipse",
    category: "shapes",
    label: "Círculo / Elipse",
    desc: "Figura circular o elíptica",
    icon: <EllipseIcon />,
    overrides: { width: 90, height: 90, fill: "#00A7D6" },
  },
  {
    id: "shape-line",
    kind: "line",
    category: "shapes",
    label: "Línea Divisoria",
    desc: "Separador de contenido",
    icon: (
      <div className="flex h-5 w-6 items-center justify-center">
        <div className="h-0.5 w-full bg-current rounded" />
      </div>
    ),
    overrides: { width: 260, height: 2, fill: "#E2E8F0" },
  },

  // Texto y Botones
  {
    id: "text-heading",
    kind: "text",
    category: "text",
    label: "Título Principal",
    desc: "Encabezado destacado institucional",
    icon: (
      <span className="font-bold text-sm text-accent">H1</span>
    ),
    overrides: { width: 260, height: 36, text: "Título del Componente", color: "#0F172A", fontSize: 22, bold: true, role: "heading" },
  },
  {
    id: "text-paragraph",
    kind: "text",
    category: "text",
    label: "Párrafo de Texto",
    desc: "Texto informativo o descriptivo",
    icon: <TextIcon />,
    overrides: { width: 280, height: 48, text: "Descripción detallada del trámite o servicio municipal.", color: "#475569", fontSize: 13, role: "text" },
  },
  {
    id: "text-button",
    kind: "rect",
    category: "text",
    label: "Botón Primario",
    desc: "Botón celeste institucional GAMC",
    icon: (
      <div className="flex h-5 w-7 items-center justify-center rounded bg-[#00A7D6] text-[9px] font-bold text-white">
        CTA
      </div>
    ),
    overrides: {
      width: 160,
      height: 42,
      fill: "#00A7D6",
      radius: 8,
      text: "Iniciar trámite →",
      color: "#ffffff",
      bold: true,
      align: "center",
      fontSize: 13,
      role: "button",
    },
  },
  {
    id: "text-button-sec",
    kind: "rect",
    category: "text",
    label: "Botón Secundario",
    desc: "Botón morado institucional GAMC",
    icon: (
      <div className="flex h-5 w-7 items-center justify-center rounded bg-[#462D81] text-[9px] font-bold text-white">
        SEC
      </div>
    ),
    overrides: {
      width: 160,
      height: 42,
      fill: "#462D81",
      radius: 8,
      text: "Más información",
      color: "#ffffff",
      bold: true,
      align: "center",
      fontSize: 13,
      role: "button",
    },
  },

  // Medios
  {
    id: "media-image",
    kind: "image",
    category: "media",
    label: "Imagen Directa",
    desc: "Foto sin máscara de forma",
    icon: <ImageIcon />,
    overrides: { width: 220, height: 140 },
  },
  {
    id: "media-icon",
    kind: "icon",
    category: "media",
    label: "Ícono SVG",
    desc: "Ícono vectorial institucional GAMC",
    icon: <IconGlyph name="star" size={18} />,
    overrides: { width: 36, height: 36, fontSize: 28, icon: "star", color: "#00A7D6" },
  },
  {
    id: "media-video",
    kind: "video",
    category: "media",
    label: "Video",
    desc: "Reproductor YouTube o archivo",
    icon: <VideoIcon />,
    overrides: { width: 280, height: 160 },
  },
];

type CategoryFilter = "all" | "frames" | "shapes" | "text" | "media";

const CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "frames", label: "Marcos" },
  { id: "shapes", label: "Formas" },
  { id: "text", label: "Texto" },
  { id: "media", label: "Medios" },
];

interface ElementToolbarProps {
  onAdd: (kind: ElementKind, overrides?: Partial<CanvasElement>) => void;
}

/** Barra lateral izquierda del constructor: herramientas visuales categorizadas y claras. */
export function ElementToolbar({ onAdd }: ElementToolbarProps) {
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");

  const filtered = TOOLS.filter((tool) => {
    const matchesCategory = filter === "all" || tool.category === filter;
    const matchesQuery =
      !query.trim() ||
      tool.label.toLowerCase().includes(query.toLowerCase()) ||
      tool.desc.toLowerCase().includes(query.toLowerCase());
    return matchesCategory && matchesQuery;
  });

  return (
    <aside aria-label="Herramientas de elementos" className="flex h-full min-h-0 flex-col overflow-hidden border-r border-line/80 bg-panel/40">
      <div className="shrink-0 border-b border-line/80 p-2.5">
        <h3 className="mb-1.5 text-xs font-semibold text-ink">Elementos y Marcos</h3>

        {/* Buscador de herramientas */}
        <div className="mb-2 flex h-7 items-center gap-1.5 rounded-md border border-line/80 bg-canvas px-2 text-xs focus-within:border-accent">
          <span className="text-ink-dim">⌕</span>
          <input
            type="search"
            placeholder="Buscar elemento…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-[11px] text-ink outline-none placeholder:text-ink-dim"
          />
        </div>

        {/* Filtros de categoría en una sola línea */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFilter(cat.id)}
              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                filter === cat.id
                  ? "bg-accent text-white"
                  : "bg-canvas/80 text-ink-dim hover:bg-hover hover:text-ink"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de herramientas en grilla compacta de 2 columnas con scroll interno seguro */}
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5 pb-6 space-y-3">
        <div className="grid grid-cols-2 gap-1.5 content-start">
          {filtered.map((tool) => (
            <button
              key={tool.id}
              type="button"
              title={`${tool.label}: ${tool.desc}`}
              onClick={() => onAdd(tool.kind, tool.overrides)}
              className="group flex items-center gap-2 rounded-lg border border-line/60 bg-canvas/60 px-2 py-1.5 text-left transition-all hover:border-accent/60 hover:bg-hover hover:shadow-xs cursor-pointer active:scale-[0.97]"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-panel text-ink transition-colors group-hover:text-accent">
                {tool.icon}
              </div>
              <div className="min-w-0 flex-1">
                <span className="block text-[11px] font-medium text-ink truncate leading-tight">{tool.label}</span>
                {tool.badge && (
                  <span className="block text-[9px] font-semibold text-accent leading-tight">{tool.badge}</span>
                )}
              </div>
            </button>
          ))}
        </div>

        {filtered.length === 0 && (
          <p className="py-6 text-center text-xs text-ink-dim">No se encontraron elementos</p>
        )}

        <div className="rounded-lg border border-dashed border-line bg-canvas/40 p-2 text-[10px] leading-relaxed text-ink-dim">
          <strong className="text-ink">Combinar piezas:</strong> Suelta textos, marcos o botones sobre una{" "}
          <span className="text-ink">Tarjeta Base</span> o <span className="text-ink">Contenedor</span> para que se
          muevan juntos.
        </div>
      </div>
    </aside>
  );
}
