import type { MunicipalSearchHit } from "./search-engine";

/** Un resultado de la búsqueda: categoría, título y descripción en una fila clara y fácil de recorrer con el teclado. */
export function SearchResultRow({ hit, active, onPick, onHover }: { hit: MunicipalSearchHit; active: boolean; onPick: () => void; onHover: () => void }) {
  return (
    <li role="option" aria-selected={active}>
      <button
        type="button"
        onClick={onPick}
        onMouseMove={onHover}
        className={`flex w-full items-center gap-4 border-l-4 px-5 py-3 text-left transition-colors cursor-pointer ${
          active ? "border-[#00A7D6] bg-[#E6F6FB]" : "border-transparent hover:bg-slate-50"
        }`}
      >
        <span className="w-20 shrink-0 text-[11px] font-bold tracking-wider text-[#008BB3] uppercase">{hit.category}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-slate-900">{hit.title}</span>
          <span className="mt-0.5 block line-clamp-1 text-[13px] text-slate-600">{hit.description}</span>
        </span>
        <span aria-hidden className={`shrink-0 text-sm font-semibold text-[#008BB3] ${active ? "opacity-100" : "opacity-0"}`}>
          Abrir →
        </span>
      </button>
    </li>
  );
}
