"use client";

import { useEffect, useState } from "react";

/** Cuánto se espera entre una página y la siguiente: el navegador atiende clics y teclas en ese respiro. */
const GAP_MS = 120;

const waiting: Array<() => void> = [];
let running = false;

function releaseNext() {
  const next = waiting.shift();
  if (!next) {
    running = false;
    return;
  }
  next();
  window.setTimeout(releaseNext, GAP_MS);
}

/**
 * Las páginas del lienzo no se dibujan todas de golpe: la que se edita sale enseguida y las demás van apareciendo una
 * a una. Dibujar diez páginas completas en el mismo instante bloquea el editor varios segundos al abrirlo.
 * Una vez dibujada, una página se queda dibujada.
 */
export function useStaggeredMount(immediate: boolean): boolean {
  const [released, setReleased] = useState(false);

  useEffect(() => {
    if (immediate || released) return;
    const release = () => setReleased(true);
    waiting.push(release);
    if (!running) {
      running = true;
      window.setTimeout(releaseNext, GAP_MS);
    }
    return () => {
      const index = waiting.indexOf(release);
      if (index >= 0) waiting.splice(index, 1);
    };
  }, [immediate, released]);

  return immediate || released;
}
