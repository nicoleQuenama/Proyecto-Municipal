import type { SearchCategory } from "./search-engine";

type Filter = SearchCategory | "all";

const FILTERS: Filter[] = ["all", "Trámite", "Servicio", "Página", "Información", "Contacto"];

/** Pestañas para acotar los resultados por categoría; la activa lleva una línea celeste debajo. */
export function SearchFilters({ value, counts, onChange }: { value: Filter; counts: Record<string, number>; onChange: (filter: Filter) => void }) {
  return (
    <div role="tablist" aria-label="Filtrar por categoría" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-3">
      {FILTERS.map((filter) => {
        const active = value === filter;
        return (
          <button
            key={filter}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(filter)}
            className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors cursor-pointer ${
              active ? "border-[#00A7D6] text-[#008BB3]" : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            {filter === "all" ? "Todo" : filter}
            <span className="ml-1.5 text-[11px] font-medium text-slate-500">{counts[filter] ?? 0}</span>
          </button>
        );
      })}
    </div>
  );
}
