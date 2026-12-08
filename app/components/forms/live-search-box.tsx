"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useNavigation } from "../navigation/navigation-context";
import { LIVE_CATEGORIES } from "../search/live-feeds";
import { liveSearch, type LiveHit } from "../search/live-search";
import { useSite } from "../site/site-context";
import type { CanvasElement } from "../site/types";

const DEBOUNCE_MS = 250;

const panel: CSSProperties = {
  position: "fixed", zIndex: 9999, maxHeight: 420, overflowY: "auto",
  background: "#fff", color: "#0F172A", borderRadius: 10, border: "1px solid #E2E8F0", textAlign: "left",
  boxShadow: "0 18px 40px -12px rgba(15,23,42,.35)",
};

/** Resultados que van llegando mientras se escribe, agrupados por categoría. */
function useLiveHits(query: string, enabled: boolean) {
  const site = useSite();
  const [state, setState] = useState<{ query: string; hits: LiveHit[] }>({ query: "", hits: [] });
  useEffect(() => {
    if (!enabled || query.trim().length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      liveSearch(site, site.sources, query).then((hits) => !cancelled && setState({ query, hits }));
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, enabled, site]);
  const ready = state.query === query && query.trim().length >= 2;
  return { hits: ready ? state.hits : [], searching: query.trim().length >= 2 && !ready };
}

interface Props {
  element: CanvasElement;
  spec: NonNullable<CanvasElement["control"]>;
  live: boolean;
  wrapper: Record<string, unknown>;
  look: CSSProperties;
}

/** El buscador del portal: autocompleta con servicios, trámites, leyes y gaceta, y noticias. */
export function LiveSearchBox({ spec, live, wrapper, look }: Props) {
  const navigation = useNavigation();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { hits, searching } = useLiveHits(query, live);

  useEffect(() => {
    const away = (event: MouseEvent) => !box.current?.contains(event.target as Node) && !(event.target as Element).closest?.('[role=listbox]') && setOpen(false);
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);

  const choose = (hit: LiveHit) => {
    setOpen(false);
    if (hit.target) navigation.followLink(hit.target);
  };
  const showPanel = live && open && query.trim().length >= 2;
  // La lista sale fuera de la sección (que recorta lo que sobresale) y sigue al campo mientras se desplaza la página.
  const [place, setPlace] = useState<CSSProperties>({});
  useEffect(() => {
    if (!showPanel) return;
    const follow = () => {
      const r = box.current?.getBoundingClientRect();
      if (r) setPlace({ top: r.bottom + 6, left: r.left, width: r.width, maxHeight: Math.max(160, window.innerHeight - r.bottom - 24) });
    };
    follow();
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [showPanel]);

  return (
    <div {...wrapper} ref={box} style={{ ...((wrapper.style as CSSProperties) || {}), position: "relative" }}>
      <input
        type="search"
        name={spec.name}
        autoComplete="off"
        placeholder={spec.placeholder || "Buscar trámites y servicios…"}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (e.key === "Enter" && hits[0]) choose(hits[0]);
        }}
        tabIndex={live ? 0 : -1}
        style={look}
      />
      {showPanel && createPortal(
        <div role="listbox" aria-label="Resultados de la búsqueda" style={{ ...panel, ...place }} onMouseDown={(e) => e.preventDefault()}>
          {searching && <p style={{ margin: 0, padding: "14px 16px", fontSize: 13, color: "#64748B" }}>Buscando…</p>}
          {!searching && hits.length === 0 && (
            <p style={{ margin: 0, padding: "14px 16px", fontSize: 13, color: "#64748B" }}>No encontramos resultados para «{query.trim()}».</p>
          )}
          {LIVE_CATEGORIES.map((category) => {
            const group = hits.filter((hit) => hit.category === category);
            if (group.length === 0) return null;
            return (
              <div key={category}>
                <p style={{ margin: 0, padding: "10px 16px 4px", fontSize: 11, fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", color: "#008BB3" }}>
                  {category}
                </p>
                {group.map((hit) => (
                  <button
                    key={hit.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => choose(hit)}
                    style={{ display: "block", width: "100%", padding: "8px 16px", textAlign: "left", background: "transparent", border: 0, cursor: "pointer" }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "#F1F9FC")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: "#0F172A", lineHeight: 1.3 }}>{hit.title}</span>
                    {hit.description && (
                      <span style={{ display: "block", fontSize: 12, color: "#64748B", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {hit.description}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}
