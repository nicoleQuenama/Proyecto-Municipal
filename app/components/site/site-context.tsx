"use client";

import { forDevice } from "../responsive/device-style";
import { ViewportContext } from "../viewport/viewport-context";

import {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type RefObject,
} from "react";
import { createSiteStore, SiteStoreContext } from "./site-selector";
import { guardAction } from "../auth/guard-actions";
import { useAuth } from "../auth/auth-context";
import { INITIAL_SITE } from "./initial-site";
import { SiteSyncContext } from "../persistence/site-sync-context";
import type { SitePatch } from "../../server/site/site-patch";
import { useSiteSync } from "../persistence/use-site-sync";
import { useBranch } from "../versioning/branch-context";
import { siteReducer } from "./site-reducer";
import { uniqueSiteElements } from "./unique-elements";
import { HistoryContext } from "./history-context";
import { UndoToast } from "./undo-toast";
import { useHistory } from "./use-history";
import { useUndoableDispatch } from "./use-undoable-dispatch";
import type { Page, SiteAction, SiteState } from "./types";

// El estado y el dispatch van en contextos separados: quien solo dispara acciones
// no se vuelve a renderizar cuando cambia el sitio.
const StateContext = createContext<SiteState | null>(null);
const DispatchContext = createContext<Dispatch<SiteAction> | null>(null);
// Porciones del sitio que cambian pocas veces: quien solo lee una de ellas no se redibuja con los demás cambios
// (mover un elemento no cambia las fuentes de datos ni la página en que se está).
const SourcesContext = createContext<SiteState["sources"] | null>(null);
const ComponentsContext = createContext<SiteState["components"] | null>(null);
const PagesContext = createContext<SiteState["pages"] | null>(null);
const CurrentPageIdContext = createContext<string | null>(null);
/** Una referencia estable al sitio actual: leerla no suscribe, así que no hace que quien la lee se redibuje con cada cambio. */
const StateRefContext = createContext<RefObject<SiteState> | null>(null);

/** Un aviso breve que se quita solo; si llegan muchos seguidos (al arrastrar) se muestra uno solo. */
function useNotice() {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 4000);
  }, []);
  return { message, say };
}

/** `initial` + `persist: false`: el visor del sitio publicado, que parte de un sitio dado y no guarda nada. */
export function SiteProvider({ children, initial = INITIAL_SITE, persist = true }: { children: ReactNode; initial?: SiteState; persist?: boolean }) {
  const [state, rawDispatch] = useReducer(siteReducer, initial, uniqueSiteElements);
  const { message, say } = useNotice();
  const branches = useBranch();
  const remote = useCallback((patch: SitePatch) => rawDispatch({ type: "remote/patch", patch }), []);
  const sync = useSiteSync(state, (saved) => rawDispatch({ type: "project/load", state: saved }), say, persist ? (branches?.branch ?? null) : null, remote);
  // Lo destructivo avisa con «Deshacer».
  const { dispatch: undoable, toast, dismiss } = useUndoableDispatch(state, rawDispatch);

  // Con acceso limitado, cada cambio pasa antes por el alcance de la persona (ver `guardAction`).
  const { currentUser } = useAuth();
  const latest = useRef(state);
  // El almacén con selectores se actualiza antes de que se dibuje lo de abajo, para que nadie lea algo viejo.
  const [store] = useState(() => createSiteStore(state));
  store.sync(state);
  useLayoutEffect(() => {
    latest.current = state;
    store.notify();
  }, [state, store]);
  // Todo cambio se anota para poder deshacerlo y rehacerlo (Ctrl+Z, Ctrl+Mayús+Z) hasta muchos pasos atrás.
  const load = useCallback((saved: SiteState) => rawDispatch({ type: "project/load", state: saved }), []);
  const history = useHistory(latest, load);
  const dispatch = useCallback<Dispatch<SiteAction>>(
    (action) => {
      const result = guardAction(action, currentUser, latest.current.pages);
      if (result.kind === "blocked") return say(result.reason);
      if (result.kind === "narrowed") say(`Se aplicó a tus ${result.count} ${result.count === 1 ? "sección" : "secciones"} con este componente; las demás no cambian.`);
      result.actions.forEach((step) => {
        history.track(step);
        undoable(step);
      });
    },
    [currentUser, undoable, say, history],
  );

  return (
    <StateContext value={state}>
      <SiteStoreContext value={store}>
      <StateRefContext value={latest}>
      <SourcesContext value={state.sources}>
      <ComponentsContext value={state.components}>
      <PagesContext value={state.pages}>
      <CurrentPageIdContext value={state.currentPageId}>
      <DispatchContext value={dispatch}>
        <SiteSyncContext value={sync}>
        <HistoryContext value={history.controls}>
        {children}
        {message && (
          <p role="status" className="fixed bottom-20 left-1/2 z-50 max-w-md -translate-x-1/2 rounded-lg bg-panel px-4 py-2 text-xs text-ink shadow-lg ring-1 ring-line">
            {message}
          </p>
        )}
        <UndoToast
          toast={toast}
          onUndo={() => {
            history.undo();
            dismiss();
          }}
          onDismiss={dismiss}
        />
        </HistoryContext>
        </SiteSyncContext>
      </DispatchContext>
      </CurrentPageIdContext>
      </PagesContext>
      </ComponentsContext>
      </SourcesContext>
      </StateRefContext>
      </SiteStoreContext>
    </StateContext>
  );
}

export function useSite(): SiteState {
  const state = useContext(StateContext);
  if (!state) throw new Error("Debe usarse dentro de <SiteProvider>");
  return state;
}

/**
 * El sitio «de ahora», sin suscribirse: para leerlo al ocurrir algo (un clic, un efecto) y no al dibujar.
 * Cientos de elementos de la página lo necesitan solo así; con `useSite()` todos se redibujarían en cada cambio.
 */
export function useSiteRef(): RefObject<SiteState> {
  const ref = useContext(StateRefContext);
  if (!ref) throw new Error("Debe usarse dentro de <SiteProvider>");
  return ref;
}

function useSlice<T>(slice: React.Context<T | null>): T {
  const value = useContext(slice);
  if (value === null) throw new Error("Debe usarse dentro de <SiteProvider>");
  return value;
}

/** Las fuentes de datos: solo se redibuja quien la usa cuando cambian las fuentes. */
export const useSources = () => useSlice(SourcesContext);
/** Los componentes del sitio. */
export const useComponents = () => useSlice(ComponentsContext);
/** Las páginas del sitio. */
export const usePages = () => useSlice(PagesContext);
/** El id de la página que se está viendo. */
export const useCurrentPageId = () => useSlice(CurrentPageIdContext);

export function useSiteDispatch(): Dispatch<SiteAction> {
  const dispatch = useContext(DispatchContext);
  const device = useContext(ViewportContext)?.device ?? "desktop";
  // En tablet o móvil el formato que se cambia es el de ese dispositivo: no debe cambiar también el de escritorio.
  const forThisDevice = useCallback<Dispatch<SiteAction>>((action) => dispatch?.(forDevice(action, device)), [dispatch, device]);
  if (!dispatch) throw new Error("Debe usarse dentro de <SiteProvider>");
  return forThisDevice;
}

/** La página que se está editando ahora mismo. */
export function useCurrentPage(): Page {
  const site = useSite();
  return site.pages.find((page) => page.id === site.currentPageId) ?? site.pages[0];
}
