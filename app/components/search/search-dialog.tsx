"use client";

import { useEffect, useRef, useState } from "react";
import { useSite, useSiteDispatch } from "../site/site-context";
import { useNavigation } from "../navigation/navigation-context";
import { searchMunicipalContent, MUNICIPAL_QUICK_SEARCHES, type SearchCategory } from "./search-engine";
import { SearchFilters } from "./search-filters";
import { SearchResultRow } from "./search-result-row";

export function SearchDialog() {
  const site = useSite();
  const dispatch = useSiteDispatch();
  const navigation = useNavigation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<SearchCategory | "all">("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOpenSearch = (e: Event) => {
      const customEvent = e as CustomEvent<{ query?: string }>;
      setQuery(customEvent.detail?.query ?? "");
      setOpen(true);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
      if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };

    window.addEventListener("cms:open-search", handleOpenSearch);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("cms:open-search", handleOpenSearch);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setSelectedCategory("all");
    }
  }, [open]);

  if (!open) return null;

  const rawHits = searchMunicipalContent(site, query);
  const hits = selectedCategory === "all" ? rawHits : rawHits.filter((hit) => hit.category === selectedCategory);
  const counts: Record<string, number> = { all: rawHits.length };
  for (const hit of rawHits) counts[hit.category] = (counts[hit.category] ?? 0) + 1;
  const current = Math.min(activeIndex, Math.max(0, hits.length - 1));

  const handleSelectHit = (pageId?: string, blockId?: string) => {
    if (pageId) {
      dispatch({ type: "page/select", id: pageId });
      navigation.followLink?.({ kind: "page", pageId });
      if (blockId) {
        setTimeout(() => {
          const target = document.querySelector(`[data-block-id="${blockId}"]`) || document.querySelector(`[data-target*="${blockId}"]`);
          target?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
      }
    }
    setOpen(false);
  };

  // Flechas para recorrer los resultados y Enter para abrir el elegido.
  const onInputKey = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) => Math.min(Math.max(0, hits.length - 1), Math.max(0, Math.min(index, hits.length - 1) + step)));
    }
    if (event.key === "Enter" && hits[current]) handleSelectHit(hits[current].pageId, hits[current].blockId);
  };

  const idle = query.trim().length === 0 && selectedCategory === "all";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buscar en el portal"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-4 pt-12 md:pt-24"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg bg-white text-slate-900 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <svg className="h-5 w-5 shrink-0 text-[#008BB3]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
            onKeyDown={onInputKey}
            placeholder="¿Qué trámite o servicio buscas?"
            aria-label="Buscar trámites y servicios"
            className="w-full bg-transparent text-lg text-slate-900 outline-hidden placeholder:text-slate-500"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
              Borrar
            </button>
          )}
          <button type="button" onClick={() => setOpen(false)} className="shrink-0 rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer">
            Cerrar
          </button>
        </div>

        {rawHits.length > 0 && <SearchFilters value={selectedCategory} counts={counts} onChange={(filter) => { setSelectedCategory(filter); setActiveIndex(0); }} />}

        <div className="min-h-56 overflow-y-auto">
          {idle && (
            <div className="border-b border-slate-200 px-5 py-4">
              <p className="text-xs font-bold tracking-wider text-slate-600 uppercase">Búsquedas frecuentes</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {MUNICIPAL_QUICK_SEARCHES.map((item) => (
                  <button key={item} type="button" onClick={() => setQuery(item)} className="rounded-md border border-slate-300 px-3 py-1.5 text-[13px] font-medium text-slate-800 hover:border-[#00A7D6] hover:bg-[#E6F6FB] cursor-pointer">
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}
          {hits.length > 0 ? (
            <ul role="listbox" aria-label="Resultados" className="py-1">
              {hits.map((hit, index) => (
                <SearchResultRow key={hit.id} hit={hit} active={index === current} onHover={() => setActiveIndex(index)} onPick={() => handleSelectHit(hit.pageId, hit.blockId)} />
              ))}
            </ul>
          ) : (
            <div className="px-5 py-12 text-center">
              <p className="text-base font-semibold text-slate-900">Sin resultados para «{query}»</p>
              <p className="mt-1 text-sm text-slate-600">Prueba con otra palabra, como patentes, salud, subsidio o certificado.</p>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-xs text-slate-600">
          <span>{hits.length} {hits.length === 1 ? "resultado" : "resultados"}</span>
          <span>↑ ↓ para moverte · Enter para abrir · Esc para cerrar</span>
        </footer>
      </div>
    </div>
  );
}
