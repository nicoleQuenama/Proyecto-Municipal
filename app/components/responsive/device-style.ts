import { updateBlock } from "../site/overrides";
import type { BlockInstance, CanvasElement, ElementOverride, SiteAction, SiteState } from "../site/types";
import { isAdaptive, type AdaptiveDevice, type Device } from "./devices";

/** Un cambio de formato hecho mientras se edita tablet o móvil: vale solo para ese dispositivo. */
export interface DeviceStyleAction {
  type: "responsive/style";
  pageId: string;
  blockId: string;
  device: AdaptiveDevice;
  elementIds: string[];
  patch: ElementOverride;
}

export const DEVICE_STYLE_HANDLERS = {
  "responsive/style": (state: SiteState, { pageId, blockId, device, elementIds, patch }: DeviceStyleAction): SiteState =>
    updateBlock(state, pageId, blockId, (block) => {
      const current = block.deviceStyles?.[device] ?? {};
      const next = { ...current };
      for (const id of elementIds) next[id] = { ...next[id], ...patch };
      return { ...block, deviceStyles: { ...block.deviceStyles, [device]: next } };
    }),
};

/** Los elementos de la sección con el formato propio que tienen en ese dispositivo (colores, textos, tamaños de letra…). */
export function withDeviceStyles(elements: CanvasElement[], block: BlockInstance, device: Device): CanvasElement[] {
  const styles = isAdaptive(device) ? block.deviceStyles?.[device] : undefined;
  if (!styles) return elements;
  return elements.map((el): CanvasElement => (styles[el.id] ? ({ ...el, ...styles[el.id] } as CanvasElement) : el));
}

const FRAME_KEYS = ["x", "y", "width", "height"];

/**
 * En tablet o móvil, el formato (color, texto, letra…) no se guarda en el diseño de escritorio sino en el de ese dispositivo.
 * Se queda como estaba lo que ya es de un dispositivo (marcos) y lo que no es formato de un elemento.
 */
export function forDevice(action: SiteAction, device: Device): SiteAction {
  if (!isAdaptive(device)) return action;
  if (action.type !== "block/style" && action.type !== "component/element") return action;
  const keys = Object.keys(action.patch);
  if (keys.length === 0 || keys.every((key) => FRAME_KEYS.includes(key))) return action;
  const elementIds = action.type === "block/style" ? action.elementIds : [action.elementId];
  return { type: "responsive/style", pageId: action.pageId, blockId: action.blockId, device, elementIds, patch: action.patch };
}
