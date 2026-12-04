"use client";

import type { Dispatch } from "react";
import type { BuilderAction, BuilderState } from "./builder-reducer";
import { fitToContent, SIZE_PRESETS } from "./size-presets";

const chip =
  "flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer";

/** Tamaños de uso común y «Ajustar al contenido»: muestra siempre las dimensiones reales de cada preset. */
export function SizeSuggestions({ state, dispatch }: { state: BuilderState; dispatch: Dispatch<BuilderAction> }) {
  const fit = fitToContent(state.elements);
  const set = (width: number, height: number) => dispatch({ type: "meta", patch: { width, height } });

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] font-medium text-ink-dim">Tamaños sugeridos</span>
      <div className="grid grid-cols-2 gap-1.5">
        {SIZE_PRESETS.map((preset) => {
          const active = state.width === preset.width && state.height === preset.height;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => set(preset.width, preset.height)}
              className={`${chip} ${
                active
                  ? "border-accent bg-accent/10 text-ink"
                  : "border-line/80 bg-canvas/50 text-ink hover:border-line hover:bg-hover"
              }`}
            >
              <span className="truncate font-medium">{preset.label}</span>
              <span className={`shrink-0 font-mono text-[10px] tabular-nums ${active ? "text-accent" : "text-ink-dim"}`}>
                {preset.width}×{preset.height}
              </span>
            </button>
          );
        })}
        {fit && (
          <button
            type="button"
            onClick={() => set(fit.width, fit.height)}
            className={`${chip} col-span-2 justify-center border-accent/60 bg-accent/5 text-accent hover:bg-accent/10`}
          >
            <span className="font-medium">Ajustar al contenido</span>
            <span className="font-mono text-[10px] tabular-nums">
              {fit.width}×{fit.height}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
