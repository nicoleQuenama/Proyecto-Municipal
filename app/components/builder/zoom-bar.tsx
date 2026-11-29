import { HandIcon, MinusIcon, PlusIcon } from "../viewport/icons";
import { zoomLabel } from "./builder-zoom";

interface ZoomBarProps {
  zoom: number;
  fitted: boolean;
  hand: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onActualSize: () => void;
  onCenter: () => void;
  onToggleHand: () => void;
}

const button = "flex h-7 min-w-7 items-center justify-center rounded-md px-1.5 text-xs hover:bg-hover";

/** Los controles del zoom del lienzo: alejar, porcentaje (100%), acercar, Ajustar, Centrar y la mano. */
export function ZoomBar({ zoom, fitted, hand, onZoomIn, onZoomOut, onFit, onActualSize, onCenter, onToggleHand }: ZoomBarProps) {
  return (
    <div role="group" aria-label="Zoom del lienzo" className="flex items-center gap-0.5 rounded-lg border border-line bg-panel p-0.5">
      <button type="button" aria-label="Alejar" title="Alejar (Ctrl −)" onClick={onZoomOut} className={`${button} cursor-pointer`}>
        <MinusIcon />
      </button>
      <button
        type="button"
        title="Restablecer a 100%"
        onClick={onActualSize}
        className={`${button} min-w-12 text-center text-xs tabular-nums cursor-pointer font-medium hover:text-accent`}
      >
        {zoomLabel(zoom)}
      </button>
      <button type="button" aria-label="Acercar" title="Acercar (Ctrl +)" onClick={onZoomIn} className={`${button} cursor-pointer`}>
        <PlusIcon />
      </button>
      <div className="mx-0.5 h-3.5 w-px bg-line" />
      <button type="button" aria-pressed={fitted} title="Ajustar a la ventana (Ctrl 0)" onClick={onFit} className={`${button} ${fitted ? "text-accent font-semibold" : ""} cursor-pointer`}>
        Ajustar
      </button>
      <button type="button" title="Centrar lienzo en pantalla" onClick={onCenter} className={`${button} cursor-pointer`}>
        Centrar
      </button>
      <button type="button" aria-pressed={hand} title="Mano: arrastra para desplazarte (o mantén Espacio)" onClick={onToggleHand} className={`${button} ${hand ? "bg-hover text-accent" : ""} cursor-pointer`}>
        <HandIcon />
      </button>
    </div>
  );
}
