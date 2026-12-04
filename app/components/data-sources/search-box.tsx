"use client";

import { useEffect, useState } from "react";
import { setQuery, usePagingState } from "./paging-store";

const WAIT_MS = 350;

/** La caja de búsqueda de una sección paginada: lo escrito viaja a la fuente en `{search}` (con una pausa al teclear). */
export function SearchBox({ blockId, placeholder, accent }: { blockId: string; placeholder: string; accent?: string }) {
  const { query } = usePagingState(blockId);
  const [text, setText] = useState(query);

  useEffect(() => {
    if (text === query) return;
    const timer = setTimeout(() => setQuery(blockId, text.trim()), WAIT_MS);
    return () => clearTimeout(timer);
  }, [text, query, blockId]);

  return (
    <form
      role="search"
      data-list-search=""
      className="flex w-full items-center gap-2 pb-4"
      onSubmit={(e) => {
        e.preventDefault();
        setQuery(blockId, text.trim());
      }}
    >
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="h-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-4 text-[15px] text-slate-900 outline-none placeholder:text-slate-500 focus:border-[var(--search-accent)]"
        style={{ ["--search-accent" as string]: accent ?? "#00A7D6" }}
      />
      <button
        type="submit"
        className="h-11 cursor-pointer rounded-md px-5 text-sm font-semibold text-white"
        style={{ background: accent ?? "#00A7D6" }}
      >
        Buscar
      </button>
    </form>
  );
}
