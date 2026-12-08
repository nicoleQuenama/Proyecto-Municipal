import type { BlockInstance, ComponentDef } from "../site/types";
import { availableWidth, isAdaptive, type Device } from "./devices";
import { visibleOn } from "./hidden-on";
import { withDeviceStyles } from "./device-style";
import { keepInside } from "./keep-inside";
import { applyLayout } from "./manual-layout";
import { stretchWide } from "./stretch-wide";
import { smartStrategy, STRATEGIES } from "./strategies";
import type { AutoStrategy } from "./types";

/** La estrategia automática de una sección en un dispositivo: la elegida o, si no, la inteligente. */
export const strategyFor = (view: ComponentDef, block: BlockInstance, device: Device, available: number): AutoStrategy =>
  (isAdaptive(device) ? block.adapt?.[device] : undefined) ?? smartStrategy(view, available);

/**
 * La sección ya con su formato, tal como se ve en un dispositivo: sin lo que se ocultó ahí, y definida a mano,
 * escalada o apilada. `available` es el ancho de su casilla (por defecto, el de la página en ese dispositivo).
 */
export function adaptToDevice(
  view: ComponentDef,
  block: BlockInstance,
  device: Device,
  flow: boolean,
  available: number = availableWidth(device),
): ComponentDef {
  const elements = withDeviceStyles(visibleOn(view.elements, device), block, device);
  const shown = elements === view.elements ? view : { ...view, elements };
  if (!isAdaptive(device)) {
    if (block.adapt?.desktop === "menu") {
      return STRATEGIES.menu(shown, available, block);
    }
    return shown;
  }

  // Cada copia de una lista repetida (tarjetas) llena su casilla: en una sola columna no queda una franja vacía al lado.
  if (block.repeat && !block.responsive?.[device] && shown.width < available) return stretchWide(shown, available);

  const layout = block.responsive?.[device];
  if (layout) return applyLayout(shown, layout);
  const strategy = strategyFor(shown, block, device, available);
  // Si la estrategia es menú (por ejemplo cabeceras en móvil y tablet), se pliega en barra con botón hamburguesa
  if (strategy === "menu") {
    return keepInside(STRATEGIES.menu(shown, available, block));
  }
  // Una sección con flex o grid ya se acomoda sola salvo que requiera menú.
  return flow ? shown : keepInside(STRATEGIES[strategy](shown, available, block));
}
