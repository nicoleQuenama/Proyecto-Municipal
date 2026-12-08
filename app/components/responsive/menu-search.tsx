"use client";

import { useState } from "react";
import { useNavigation } from "../navigation/navigation-context";
import { searchMunicipalContent } from "../search/search-engine";
import { useSite, useSiteDispatch } from "../site/site-context";
import { panelText } from "./menu-colors";

const MAX_RESULTS = 6;

interface MenuSearchProps {
  placeholder: string;
  background: string;
  color?: string;
  onDone: () => void;
}

/** La búsqueda dentro del menú móvil: se escribe aquí mismo y los resultados salen debajo, sin abrir ninguna ventana. */
export function MenuSearch({ placeholder, background, color, onDone }: MenuSearchProps) {
  const site = useSite();
  const dispatch = useSiteDispatch();
  const navigation = useNavigation();
  const [query, setQuery] = useState("");
  const text = panelText(background, "#ffffff", color);
  const hits = query.trim() ? searchMunicipalContent(site, query).slice(0, MAX_RESULTS) : [];

  const open = (pageId?: string) => {
    if (!pageId) return;
    dispatch({ type: "page/select", id: pageId });
    navigation.followLink?.({ kind: "page", pageId });
    onDone();
  };

  return (
    <li className="py-2 border-b border-current/15" style={{ color: text }}>
      <label className="flex w-full items-center gap-2.5 rounded-lg border border-current/25 bg-current/10 px-3.5 py-2.5 text-sm focus-within:border-current/60">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && open(hits[0]?.pageId)}
          placeholder={placeholder}
          aria-label="Buscar trámites y servicios"
          style={{ color: "inherit" }}
          className="min-w-0 flex-1 bg-transparent outline-hidden placeholder:text-current placeholder:opacity-85"
        />
      </label>
      {query.trim() && (
        <ul className="mt-2 space-y-1" role="listbox" aria-label="Resultados">
          {hits.map((hit) => (
            <li key={hit.id} role="option" aria-selected={false}>
              <button type="button" onClick={() => open(hit.pageId)} className="w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-current/10 cursor-pointer">
                <span className="block font-semibold">{hit.title}</span>
                <span className="block text-xs opacity-75">{hit.category}</span>
              </button>
            </li>
          ))}
          {hits.length === 0 && <li className="px-2.5 py-2 text-sm opacity-75">Sin resultados para «{query}»</li>}
        </ul>
      )}
    </li>
  );
}
