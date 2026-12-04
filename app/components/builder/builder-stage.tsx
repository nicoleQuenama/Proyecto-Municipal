"use client";

import { useMemo, useRef, type Dispatch } from "react";
import { BuilderCanvas } from "./builder-canvas";
import type { BuilderAction, BuilderState } from "./builder-reducer";
import { VIEW_PADDING } from "./builder-zoom";
import { CanvasToolbar } from "./canvas-toolbar";
import { usePan } from "./use-pan";
import { useBuilderZoom } from "./use-builder-zoom";
import { ZoomBar } from "./zoom-bar";

/** La zona del lienzo: barra de zoom, ventana con desplazamiento, el lienzo escalado y barra de estado inferior. */
export function BuilderStage({
  state,
  dispatch,
  error,
  onOpenGuide,
}: {
  state: BuilderState;
  dispatch: Dispatch<BuilderAction>;
  error?: string | null;
  onOpenGuide?: () => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const size = useMemo(() => ({ width: state.width, height: state.height }), [state.width, state.height]);
  const zoom = useBuilderZoom(viewport, size);
  const pan = usePan(viewport);

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-canvas">
      <CanvasToolbar
        size={size}
        zoomBar={
          <ZoomBar
            {...zoom}
            hand={pan.hand}
            onToggleHand={() => pan.setHand(!pan.hand)}
            onZoomIn={zoom.zoomIn}
            onZoomOut={zoom.zoomOut}
            onFit={zoom.fit}
            onActualSize={zoom.actualSize}
            onCenter={zoom.center}
          />
        }
      />

      <div
        ref={viewport}
        aria-label="Ventana del lienzo"
        className="min-h-0 flex-1 overflow-auto"
        style={{ cursor: pan.cursor }}
        {...pan.handlers}
      >
        <div
          className="flex min-h-full min-w-full items-center justify-center"
          style={{
            minWidth: Math.max(size.width * zoom.zoom + 2 * VIEW_PADDING, 0),
            minHeight: Math.max(size.height * zoom.zoom + 2 * VIEW_PADDING, 0),
            padding: VIEW_PADDING,
          }}
        >
          {/* La caja ocupa el tamaño ya escalado; el lienzo se dibuja a escala real y se reduce con transform. */}
          <div className="flex shrink-0 flex-col">
            <div className="pointer-events-none mb-1.5 flex items-center justify-between gap-3 px-0.5 text-[11px]">
              <span className="truncate font-medium text-ink-dim">
                {state.name.trim() || "Marco del componente"}
              </span>
              <span className="shrink-0 font-mono text-[10px] text-ink-dim/80 tabular-nums">
                {size.width} × {size.height} px
              </span>
            </div>

            <div className="relative ring-1 ring-white/10" style={{ width: size.width * zoom.zoom, height: size.height * zoom.zoom }}>
              <div style={{ width: size.width, height: size.height, transform: `scale(${zoom.zoom})`, transformOrigin: "0 0" }}>
                <BuilderCanvas state={state} dispatch={dispatch} />
              </div>

              {/* Indicadores visuales de esquina para sugerir redimensionamiento */}
              <span aria-hidden className="pointer-events-none absolute -top-1 -left-1 h-2 w-2 rounded-xs border border-accent bg-canvas" />
              <span aria-hidden className="pointer-events-none absolute -top-1 -right-1 h-2 w-2 rounded-xs border border-accent bg-canvas" />
              <span aria-hidden className="pointer-events-none absolute -bottom-1 -left-1 h-2 w-2 rounded-xs border border-accent bg-canvas" />
              <span aria-hidden className="pointer-events-none absolute -bottom-1 -right-1 h-2 w-2 rounded-xs border border-accent bg-canvas" />
            </div>
          </div>
        </div>
      </div>

      <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-panel px-3 py-1.5 text-[11px]">
        {error ? (
          <div role="alert" className="flex min-w-0 items-center gap-2 text-red-400 font-medium">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span className="truncate">{error}</span>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2.5 text-ink-dim">
            {onOpenGuide && (
              <button
                type="button"
                onClick={onOpenGuide}
                className="flex shrink-0 items-center gap-1 rounded border border-accent/40 bg-accent/10 px-2 py-0.5 font-medium text-accent hover:bg-accent/20 cursor-pointer transition-colors"
              >
                <span className="font-bold">?</span>
                <span>Ver combinaciones y atajos</span>
              </button>
            )}
            <span className="hidden lg:inline truncate">
              Ctrl+Clic: multiselección · Ctrl+D: duplicar · Espacio+arrastrar: mover lienzo
            </span>
          </div>
        )}

        <div className="shrink-0 text-ink-dim tabular-nums">
          <span>
            {state.elements.length} {state.elements.length === 1 ? "elemento" : "elementos"} en el lienzo
          </span>
        </div>
      </footer>
    </div>
  );
}
