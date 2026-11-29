"use client";

import type { Dispatch } from "react";
import type { BuilderAction, BuilderState } from "./builder-reducer";
import { CanvasProperties } from "./canvas-properties";
import { ElementProperties } from "./element-properties";

interface PropertiesPanelProps {
  state: BuilderState;
  dispatch: Dispatch<BuilderAction>;
  newId: () => string;
  onOpenGuide?: () => void;
}

/** El panel de la derecha: las propiedades del elemento seleccionado o, sin selección, las del componente. */
export function PropertiesPanel({ state, dispatch, newId, onOpenGuide }: PropertiesPanelProps) {
  const element = state.elements.find((e) => e.id === state.selectedId);

  if (!element) return <CanvasProperties state={state} dispatch={dispatch} onOpenGuide={onOpenGuide} />;
  return (
    <div className="space-y-3">
      {state.alsoSelectedIds.length > 0 && (
        <div className="rounded-md border border-accent/40 bg-accent/10 px-2.5 py-1.5 text-[11px] text-accent">
          {state.alsoSelectedIds.length + 1} elementos seleccionados · Se mueven, copian o eliminan juntos.
        </div>
      )}
      <ElementProperties key={element.id} element={element} state={state} dispatch={dispatch} newId={newId} />
    </div>
  );
}
