"use client";

import type { Dispatch } from "react";
import { MAX_CANVAS_HEIGHT, MAX_CANVAS_WIDTH, MIN_CANVAS_SIZE } from "../canvas-editing/limits";
import { NumberField } from "../ui/number-field";
import type { BuilderAction, BuilderState } from "./builder-reducer";
import { CategorySelect } from "./category-select";
import { Field, inputClass } from "./panel-fields";
import { SizeSuggestions } from "./size-suggestions";

/** Las propiedades del componente entero (cuando no hay ningún elemento seleccionado). */
export function CanvasProperties({
  state,
  dispatch,
  onOpenGuide,
}: {
  state: BuilderState;
  dispatch: Dispatch<BuilderAction>;
  onOpenGuide?: () => void;
}) {
  const atMax = state.width >= MAX_CANVAS_WIDTH || state.height >= MAX_CANVAS_HEIGHT;

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-[11px] font-semibold tracking-wider text-ink-dim uppercase">Componente</h3>

      <Field label="Categoría">
        <CategorySelect
          value={state.category}
          onChange={(category) => dispatch({ type: "meta", patch: { category } })}
          className={inputClass}
        />
        <span className="text-[10px] leading-snug text-ink-dim">
          Tarjetas y Botones respetan su ancho exacto en la página; Secciones y Hero se adaptan a todo el ancho.
        </span>
      </Field>

      <div className="flex flex-col gap-2 border-t border-line/70 pt-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-ink-dim">Dimensiones del lienzo</span>
          <span className="font-mono text-[10px] text-ink-dim">px</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Ancho (W)"
            value={state.width}
            min={MIN_CANVAS_SIZE}
            max={MAX_CANVAS_WIDTH}
            onChange={(width) => dispatch({ type: "meta", patch: { width } })}
          />
          <NumberField
            label="Alto (H)"
            value={state.height}
            min={MIN_CANVAS_SIZE}
            max={MAX_CANVAS_HEIGHT}
            onChange={(height) => dispatch({ type: "meta", patch: { height } })}
          />
        </div>

        <p className={`text-[10px] tabular-nums ${atMax ? "text-amber-400" : "text-ink-dim/80"}`}>
          {atMax
            ? `Límite máximo alcanzado (${MAX_CANVAS_WIDTH} × ${MAX_CANVAS_HEIGHT} px)`
            : `Mín. ${MIN_CANVAS_SIZE} px · Máx. ${MAX_CANVAS_WIDTH} × ${MAX_CANVAS_HEIGHT} px`}
        </p>
      </div>

      <div className="border-t border-line/70 pt-3">
        <SizeSuggestions state={state} dispatch={dispatch} />
      </div>

      <div className="mt-1 space-y-2 rounded-lg border border-line/80 bg-canvas/60 p-3 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-ink">Combinaciones rápidas</span>
          {onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="text-[10px] font-semibold text-accent hover:underline cursor-pointer"
            >
              Ver guía (?)
            </button>
          )}
        </div>
        <ul className="space-y-1.5 text-ink-dim leading-snug">
          <li>
            <strong className="text-ink">Acoplar en tarjeta:</strong> Suelta textos, marcos o botones sobre una Tarjeta
            Base para moverlos juntos.
          </li>
          <li>
            <strong className="text-ink">Subir foto:</strong> Arrastra una imagen desde tu PC sobre cualquier Marco.
          </li>
          <li>
            <strong className="text-ink">Teclado:</strong> <span className="text-ink">Ctrl+Clic</span> elige varios ·{" "}
            <span className="text-ink">Ctrl+D</span> duplica · <span className="text-ink">Alt</span> suelta libre.
          </li>
        </ul>
      </div>
    </div>
  );
}
