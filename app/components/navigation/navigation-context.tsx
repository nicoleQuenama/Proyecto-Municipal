"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { openModalFor } from "../modal/modal-state";
import type { OpenModal } from "../modal/types";
import { ParamsContext } from "../dynamic/params-context";
import { effectiveParams, paramsOf, type RouteValues } from "../dynamic/route-params";
import { pageWithRole } from "../site/page-roles";
import { useSite, useSiteDispatch } from "../site/site-context";
import { normalizeExternalUrl, resolveTransition } from "./links";
import type { ElementRef, LinkEditorTarget, LinkTarget, NavMode, Point, Transition } from "./types";

/** Atributo que marca un elemento como destino donde soltar una flecha. */
export const DROP_ATTRIBUTE = "data-link-drop";
export const EXTERNAL_DROP = "external";
export const pageDrop = (pageId: string) => `page:${pageId}`;

const NOTICE_MS = 4000;

/** Lo que se mueve el puntero (px) para que un clic sobre el ícono no cuente como arrastre. */
const DRAG_THRESHOLD = 6;

export interface Connecting {
  from: Point;
  to: Point;
}

interface NavigationContextValue {
  mode: NavMode;
  setMode: (mode: NavMode) => void;
  /** Empieza una flecha desde un elemento: al soltarla sobre una página la enlaza; si no se arrastra, abre el editor. */
  startConnect: (element: ElementRef, from: Point) => void;
  /** La transición que se está reproduciendo y un contador que cambia con cada navegación. */
  transition: Transition | null;
  transitionKey: number;
  /** Sigue un enlace en la vista previa: cambia de página con su transición, o abre el sitio externo. */
  followLink: (link: LinkTarget) => void;
  /** Los parámetros de la página en pantalla (`{ id: "25" }`); vacío si no es dinámica. */
  params: RouteValues;
  notice: string | null;
  /** La ventana modal abierta, si hay una. */
  modal: OpenModal | null;
  closeModal: () => void;
}

export const NavigationContext = createContext<NavigationContextValue | null>(null);

/**
 * El gesto de conectar un elemento con una página (la flecha que sigue al puntero) cambia en cada movimiento: va aparte,
 * para que no redibuje todas las secciones de la página a cada pixel que se mueve el ratón.
 */
export interface ConnectionValue {
  /** La flecha que se está arrastrando, si hay una. */
  connecting: Connecting | null;
  /** El destino que hay bajo la flecha ahora mismo ("page:servicios", "external"). */
  hotDrop: string | null;
  /** El elemento cuyo enlace se edita ahora, si hay uno. */
  linkEditor: LinkEditorTarget | null;
  closeLinkEditor: () => void;
}
const ConnectionContext = createContext<ConnectionValue>({ connecting: null, hotDrop: null, linkEditor: null, closeLinkEditor: () => {} });
export const useConnection = () => useContext(ConnectionContext);

export function useNavigation() {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error("Debe usarse dentro de <NavigationProvider>");
  return ctx;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const dropTargetAt = (x: number, y: number): string | null =>
  document.elementFromPoint(x, y)?.closest(`[${DROP_ATTRIBUTE}]`)?.getAttribute(DROP_ATTRIBUTE) ?? null;

/** `initialMode`: una vista previa incrustada (p. ej. en el editor de código) nace en «Probar». */
export function NavigationProvider({ children, initialMode = "edit", locked = false }: { children: ReactNode; initialMode?: NavMode; /** El visor público no puede salir de «Probar». */ locked?: boolean }) {
  const { pages, currentPageId, navigation } = useSite();
  const dispatch = useSiteDispatch();

  const [mode, setModeState] = useState<NavMode>(initialMode);
  const [connecting, setConnecting] = useState<Connecting | null>(null);
  const [hotDrop, setHotDrop] = useState<string | null>(null);
  const [transition, setTransition] = useState<Transition | null>(null);
  const [transitionKey, setTransitionKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [linkEditor, setLinkEditor] = useState<LinkEditorTarget | null>(null);
  // Los parámetros con que se llegó a una página dinámica al seguir un enlace.
  const [modal, setModal] = useState<OpenModal | null>(null);
  const [visit, setVisit] = useState<{ pageId: string; values: RouteValues } | null>(null);
  // Las páginas por las que se pasó al probar el sitio: «volver» regresa a la anterior.
  const trail = useRef<{ pageId: string; values: RouteValues }[]>([]);
  const source = useRef<ElementRef | null>(null);
  const origin = useRef<Point | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  const stopConnecting = useCallback(() => {
    source.current = null;
    setConnecting(null);
    setHotDrop(null);
  }, []);

  const setMode = useCallback(
    (next: NavMode) => {
      if (locked && next !== initialMode) return;
      stopConnecting();
      setLinkEditor(null);
      setTransition(null); // la primera página de una vista previa no se anima
      setVisit(null);
      setModal(null);
      trail.current = [];
      setModeState(next);
    },
    [stopConnecting, locked, initialMode],
  );

  const startConnect = useCallback((element: ElementRef, from: Point) => {
    source.current = element;
    origin.current = from;
    setLinkEditor(null);
    setConnecting({ from, to: from });
  }, []);

  const closeLinkEditor = useCallback(() => setLinkEditor(null), []);

  const current = pages.find((page) => page.id === currentPageId);
  const arrived = mode === "preview" && visit?.pageId === currentPageId ? visit.values : undefined;
  const paramsKey = JSON.stringify(effectiveParams(current?.route, current?.previewParams, arrived));
  // Estable mientras los valores no cambien, para que las fuentes no se vuelvan a pedir sin motivo.
  const params = useMemo<RouteValues>(() => JSON.parse(paramsKey), [paramsKey]);

  const closeModal = useCallback(() => setModal(null), []);

  // Lo que `followLink` necesita se lee al seguir el enlace: así su identidad no cambia con cada edición de las páginas
  // (si cambiara, todo lo que usa la navegación —cada sección de la página— se redibujaría con cada cambio).
  const live = useRef({ pages, currentPageId, params, defaultTransition: navigation.defaultTransition });
  useLayoutEffect(() => {
    live.current = { pages, currentPageId, params, defaultTransition: navigation.defaultTransition };
  });

  const followLink = useCallback(
    (link: LinkTarget) => {
      const { pages, currentPageId, params, defaultTransition } = live.current;
      if (link.kind === "close-modal") return setModal(null);
      if (link.kind === "modal") return setModal(openModalFor(link, pages));
      if (link.kind === "external") {
        const url = normalizeExternalUrl(link.url);
        if (!url) return notify("Este enlace todavía no tiene una URL válida.");

        // En la vista previa siempre se abre en una pestaña nueva, para no perder el trabajo.
        window.open(url, "_blank", "noopener,noreferrer");
        notify(
          link.newTab
            ? `Abre ${url} en una pestaña nueva.`
            : `En el sitio real abriría ${url} en esta misma pestaña.`,
        );
        return;
      }

      setModal(null); // ir a otra página cierra la ventana
      const target = pages.find((page) => page.id === link.pageId);
      if (!target || target.hidden) {
        // Un enlace roto lleva a la página «No encontrada» si el sitio tiene una.
        const missing = pageWithRole(pages, "not-found");
        if (missing && missing.id !== currentPageId) {
          setVisit({ pageId: missing.id, values: {} });
          setTransition(null);
          setTransitionKey((key) => key + 1);
          dispatch({ type: "page/select", id: missing.id });
        }
        return;
      }

      // Una página dinámica puede enlazarse a sí misma con otro id (el siguiente, el anterior…).
      const values = effectiveParams(target.route, target.previewParams, link.params);
      const unset = paramsOf(target.route).filter((name) => !link.params?.[name]);
      if (unset.length > 0) {
        notify(
          `«${target.name}» es dinámica y este enlace no dice qué ${unset.join(", ")} usar: se muestra el ejemplo (${unset.map((n) => `${n} = ${values[n]}`).join(", ")}). Selecciona el enlace y rellena sus datos en el panel derecho.`,
        );
      }
      if (target.id === currentPageId && JSON.stringify(values) === JSON.stringify(params)) return;
      trail.current.push({ pageId: currentPageId, values: params });
      setVisit({ pageId: target.id, values });
      setTransition(resolveTransition(link, defaultTransition));
      setTransitionKey((key) => key + 1);
      dispatch({ type: "page/select", id: link.pageId });
    },
    [dispatch, notify],
  );

  // Una página nueva se abre arriba, como en cualquier sitio: no a la altura en que estaba la anterior.
  useEffect(() => {
    if (mode !== "preview" || transitionKey === 0) return;
    window.scrollTo(0, 0);
    document.querySelectorAll<HTMLElement>("[data-site-page]").forEach((page) => {
      for (let node: HTMLElement | null = page; node; node = node.parentElement) if (node.scrollTop > 0) node.scrollTop = 0;
    });
  }, [transitionKey, mode]);

  // «Volver»: cualquier botón (con un código que lance este evento) regresa a la página anterior.
  useEffect(() => {
    const onBack = () => {
      const previous = trail.current.pop();
      if (!previous) return;
      setVisit(previous);
      setTransition(null);
      setTransitionKey((key) => key + 1);
      dispatch({ type: "page/select", id: previous.pageId });
    };
    window.addEventListener("cms:back", onBack);
    return () => window.removeEventListener("cms:back", onBack);
  }, [dispatch]);

  const isConnecting = connecting !== null;

  // Mientras se arrastra una flecha: seguir el puntero y, al soltar, enlazar con lo que haya debajo.
  useEffect(() => {
    if (!isConnecting) return;

    const onMove = (e: PointerEvent) => {
      setConnecting((current) => current && { ...current, to: { x: e.clientX, y: e.clientY } });
      setHotDrop(dropTargetAt(e.clientX, e.clientY));
    };

    const onUp = (e: PointerEvent) => {
      const from = source.current;
      const anchor = { x: e.clientX, y: e.clientY };
      const dragged = origin.current !== null && distance(origin.current, anchor) >= DRAG_THRESHOLD;
      const drop = dragged ? dropTargetAt(e.clientX, e.clientY) : null;

      if (from && !dragged) {
        setLinkEditor({ ...from, anchor }); // un clic en el ícono, sin arrastrar
      } else if (from && drop === EXTERNAL_DROP) {
        dispatch({ type: "link/set", ...from, link: { kind: "external", url: "", newTab: true } });
        setLinkEditor({ ...from, anchor }); // falta escribir la URL
      } else if (from && drop?.startsWith("page:")) {
        dispatch({ type: "link/set", ...from, link: { kind: "page", pageId: drop.slice("page:".length) } });
      }
      stopConnecting();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stopConnecting);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", stopConnecting);
    };
  }, [isConnecting, dispatch, stopConnecting]);

  // Esc cancela la flecha o, en la vista previa, vuelve a editar (el editor de enlace se cierra solo).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      if (isConnecting) stopConnecting();
      else if (mode === "preview") setMode("edit");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, isConnecting, stopConnecting, setMode]);

  const connection = useMemo<ConnectionValue>(() => ({ connecting, hotDrop, linkEditor, closeLinkEditor }), [connecting, hotDrop, linkEditor, closeLinkEditor]);
  const value = useMemo<NavigationContextValue>(
    () => ({
      mode,
      setMode,
      startConnect,
      transition,
      transitionKey,
      followLink,
      params,
      notice,
      modal,
      closeModal,
    }),
    [modal, closeModal, mode, setMode, startConnect, transition, transitionKey, followLink, params, notice],
  );

  return (
    <NavigationContext value={value}>
      <ConnectionContext value={connection}>
        <ParamsContext value={params}>{children}</ParamsContext>
      </ConnectionContext>
    </NavigationContext>
  );
}
