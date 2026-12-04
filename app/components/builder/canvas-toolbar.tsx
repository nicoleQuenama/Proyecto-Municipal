import type { ReactNode } from "react";
import { CanvasToggles } from "../canvas-editing/canvas-toggles";
import type { Size } from "../canvas-editing/limits";

/** Opciones de ayuda del lienzo y controles de zoom. */
export function CanvasToolbar({ zoomBar }: { size: Size; zoomBar: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/80 bg-panel/20 px-3 py-1.5 text-xs">
      <CanvasToggles />
      <div className="ml-auto">{zoomBar}</div>
    </div>
  );
}
