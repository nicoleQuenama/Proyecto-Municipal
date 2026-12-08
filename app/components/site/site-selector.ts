"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import type { SiteState } from "./types";

/** Un almacén mínimo con el sitio de ahora: quien lo lee con un selector solo se redibuja cuando cambia lo que eligió. */
export interface SiteStore {
  get: () => SiteState;
  /** Pone el sitio de ahora al dibujar (sin avisar: quien se dibuja en esta pasada ya lo lee nuevo). */
  sync: (state: SiteState) => void;
  /** Avisa, ya dibujado, a quien no se redibujó por su cuenta (una pieza que no cambió de props). */
  notify: () => void;
  subscribe: (listener: () => void) => () => void;
}

export function createSiteStore(initial: SiteState): SiteStore {
  let current = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    sync: (state) => {
      current = state;
    },
    notify: () => listeners.forEach((listener) => listener()),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export const SiteStoreContext = createContext<SiteStore | null>(null);

/**
 * Lee una parte del sitio. El selector debe devolver siempre lo mismo mientras esa parte no cambie
 * (un número, un texto, un objeto o lista del propio sitio; nunca uno recién creado).
 * Es lo que permite que cientos de piezas de la página no se redibujen cuando se mueve una sola.
 */
export function useSiteSelector<T>(select: (state: SiteState) => T): T {
  const store = useContext(SiteStoreContext);
  if (!store) throw new Error("Debe usarse dentro de <SiteProvider>");
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.get()),
    () => select(store.get()),
  );
}
