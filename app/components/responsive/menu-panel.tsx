"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { IconGlyph } from "../icons/icon-glyph";
import { PANEL_STYLES } from "./menu-panels";
import type { MenuPanel } from "./types";

interface MenuPanelProps {
  kind: MenuPanel;
  background: string;
  color?: string;
  /** El botón que lo abrió: el foco vuelve a él al cerrar. */
  opener: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  children: ReactNode;
}

/** La página donde está la sección: ahí van el velo y los paneles que la cubren. */
const pageOf = (element: Element | null): Element | null => element?.closest("[data-site-page]") ?? null;

/** Dónde acaba la sección del botón dentro de la página, tal como se ve ahora (con la cabecera fija ya desplazada) y sin zoom. */
function sectionBottom(opener: Element | null, page: Element): number {
  const section = opener?.parentElement;
  if (!section) return 0;
  const scale = page.getBoundingClientRect().width / (page as HTMLElement).offsetWidth || 1;
  return (section.getBoundingClientRect().bottom - page.getBoundingClientRect().top) / scale;
}

/** El contenedor que se desplaza con la página: mientras el menú está abierto no debe moverse, o el panel se despega de su cabecera. */
function scrollParent(element: Element | null): HTMLElement | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) return node;
  }
  return document.scrollingElement as HTMLElement | null;
}

/** El panel del menú abierto, con velo, animación de entrada, Esc para cerrar y el foco dentro. */
export function MenuPanelView({ kind, background, color, opener, onClose, children }: MenuPanelProps) {
  const style = PANEL_STYLES[kind];
  const panel = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const page = pageOf(opener.current);

  // Con el menú abierto la página no se desplaza.
  useEffect(() => {
    const scroller = scrollParent(opener.current);
    if (!scroller) return;
    const before = scroller.style.overflowY;
    scroller.style.overflowY = "hidden";
    return () => {
      scroller.style.overflowY = before;
    };
  }, [opener]);

  useEffect(() => {
    const element = panel.current;
    const button = opener.current;
    veilRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    element?.animate(style.enter, { duration: 220, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    element?.querySelector<HTMLElement>("button:not([disabled])")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      button?.focus();
    };
  }, [style, opener, onClose]);

  const veil = (
    <div ref={veilRef} aria-hidden onClick={onClose} className="absolute inset-0 z-[55] bg-black/45" />
  );
  // El desplegable también va en la página (si no, las secciones de abajo lo tapan), justo bajo la sección del botón.
  const portal = style.coversPage || kind === "drop";
  const frame = kind === "drop" && page ? { ...style.frame, top: sectionBottom(opener.current, page) } : style.frame;
  const body = (
    <div
      ref={panel}
      id="menu-panel"
      role="dialog"
      aria-modal={style.coversPage}
      aria-label="Menú"
      className="z-[60] overflow-y-auto p-4 shadow-2xl"
      style={{ ...frame, background, color }}
    >
      {style.coversPage && (
        <button
          type="button"
          aria-label="Cerrar el menú"
          onClick={onClose}
          className="mb-2 ml-auto flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/10 cursor-pointer"
        >
          <IconGlyph name="close" size={24} />
        </button>
      )}
      <nav aria-label="Menú">
        <ul>{children}</ul>
      </nav>
    </div>
  );

  return (
    <>
      {page ? createPortal(veil, page) : null}
      {portal && page ? createPortal(body, page) : body}
    </>
  );
}
