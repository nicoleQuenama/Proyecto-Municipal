"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CodeSource, Library } from "../site/types";
import { useConsoleSink } from "./console-sink";
import { buildSrcDoc, type SharedAssets } from "./build-srcdoc";
import {
  CLEAR_MESSAGE,
  ELEMENT_MESSAGE,
  HIGHLIGHT_MESSAGE,
  LOG_MESSAGE,
  SIZE_MESSAGE,
  type ConsoleEntry,
  type ElementHighlight,
  type ElementPick,
} from "./messages";
import { useOrigin } from "./use-origin";

const MIN_HEIGHT = 48;

interface CodeFrameProps {
  code: CodeSource;
  libraries: Library[];
  /** Variables, CSS global y funciones del proyecto que el código también puede usar. */
  shared: SharedAssets;
  title: string;
  /** Alto inicial y mínimo mientras el contenido avisa de su tamaño real. */
  minHeight?: number;
  /** Alto fijo: si se fija, el iframe no se auto-ajusta al contenido (es la altura que eligió la persona). */
  height?: number;
  /** Lo que el código escribe en su consola. */
  onConsole?: (entry: ConsoleEntry) => void;
  /** Un elemento de la vista previa se señala o se selecciona. */
  onElement?: (pick: ElementPick) => void;
  /** Elemento que el editor quiere resaltar. */
  highlight?: ElementHighlight | null;
}

/**
 * El código del usuario, aislado en un iframe con `sandbox`: sin `allow-same-origin` no puede
 * leer ni cambiar el editor, ni su estado, ni sus cookies. Se ajusta solo a la altura del contenido.
 */
export function CodeFrame({
  code,
  libraries,
  shared,
  title,
  minHeight = MIN_HEIGHT,
  height: fixedHeight,
  onConsole,
  onElement,
  highlight,
}: CodeFrameProps) {
  const origin = useOrigin();
  const sink = useConsoleSink();
  const ref = useRef<HTMLIFrameElement>(null);
  const [autoHeight, setAutoHeight] = useState(minHeight);
  // El alto elegido es un mínimo: nunca queda más bajo que el contenido, o el iframe mostraría su propia barra de scroll.
  const height = Math.max(fixedHeight ?? 0, autoHeight);
  // El señalador (caja morada con etiqueta) solo existe en el editor de código; en el lienzo y en «Probar» no estorba.
  const inspect = onElement !== undefined || highlight !== undefined;
  const srcDoc = useMemo(() => buildSrcDoc(code, libraries, origin, shared, inspect), [code, libraries, origin, shared, inspect]);

  // Los avisos llegan del iframe y se reparten a quien los pida, sin volver a suscribirse en cada edición.
  const listeners = useRef({ onConsole, onElement, sink });
  useEffect(() => {
    listeners.current = { onConsole, onElement, sink };
  }, [onConsole, onElement, sink]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const frame = ref.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== "object") return;

      if (data.type === SIZE_MESSAGE) {
        if (typeof data.height === "number") {
          const next = Math.max(minHeight, Math.ceil(data.height));
          setAutoHeight((prev) => (Math.abs(prev - next) > 1 ? next : prev));
        }
        return;
      }
      if (data.type === LOG_MESSAGE) {
        if (typeof data.text === "string") {
          const entry: ConsoleEntry = {
            level: data.level ?? "log",
            text: data.text,
            at: typeof data.at === "number" ? data.at : Date.now(),
            source: title,
          };
          listeners.current.onConsole?.(entry);
          listeners.current.sink?.(entry);
        }
        return;
      }
      if (data.type === ELEMENT_MESSAGE) {
        listeners.current.onElement?.({ action: data.action, path: data.path, tag: data.tag, html: data.html });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [minHeight, title]);

  /** Manda al iframe el resaltado que toca. */
  const sendHighlight = useCallback(() => {
    const frame = ref.current?.contentWindow;
    if (!frame) return;
    frame.postMessage(
      highlight
        ? { type: HIGHLIGHT_MESSAGE, ...highlight }
        : { type: CLEAR_MESSAGE },
      "*",
    );
  }, [highlight]);

  // Al cambiar lo que hay que resaltar, o al recargarse el iframe, se vuelve a aplicar.
  useEffect(() => {
    sendHighlight();
  }, [sendHighlight, srcDoc]);

  // Sin origen aún (servidor) no hay a dónde apuntar las librerías: se dibuja al llegar al navegador.
  if (!origin) return <div style={{ height: minHeight }} />;

  return (
    <iframe
      ref={ref}
      title={title}
      srcDoc={srcDoc}
      sandbox="allow-scripts allow-forms allow-popups"
      onLoad={sendHighlight}
      className="block w-full border-0 bg-transparent"
      style={{ height }}
    />
  );
}
