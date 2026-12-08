import { fetchSource } from "../data-sources/fetch-source";
import { PAGING_KEYS } from "../data-sources/paging";
import type { DataSource } from "../data-sources/types";

/** Las categorías del buscador, en el orden en que se muestran. */
export const LIVE_CATEGORIES = ["Servicios", "Trámites", "Leyes y Gaceta", "Noticias"] as const;
export type LiveCategory = (typeof LIVE_CATEGORIES)[number];

/** Lo que traen las listas del portal (la misma forma que usan las tarjetas). */
export interface FeedItem {
  titulo?: string;
  texto?: string;
  kicker?: string;
  etiqueta?: string;
  enlace?: string;
  ep?: string;
  slug?: string;
}

export interface Feed {
  category: LiveCategory;
  /** Las fuentes del sitio que alimentan la categoría. */
  sourceIds: string[];
  /** Si la API busca sola: la fuente se pide con la consulta. Si no, se traen las listas y se filtra aquí. */
  remote?: (source: DataSource, query: string) => DataSource;
  pages?: number;
}

/** Cada categoría con de dónde saca sus resultados. Una categoría nueva es una entrada nueva. */
export const FEEDS: Feed[] = [
  { category: "Servicios", sourceIds: ["src-cb-servicios", "src-cb-otras-secciones", "src-cb-ciudad"] },
  {
    category: "Leyes y Gaceta",
    sourceIds: ["src-cb-gaceta"],
    remote: (source, query) => ({ ...source, query: [{ key: "page", value: "1" }, { key: "search", value: query }] }),
  },
  { category: "Noticias", sourceIds: ["src-cb-noticias-lista"], pages: 3 },
];

const CACHE_MS = 5 * 60_000;
const cache = new Map<string, { at: number; items: FeedItem[] }>();

/** Los elementos de la lista de una fuente (la forma `{ items }` o un arreglo), con memoria por unos minutos. */
async function itemsOf(source: DataSource, params: Record<string, string> = {}): Promise<FeedItem[]> {
  const key = JSON.stringify([source.id, source.query, params]);
  const known = cache.get(key);
  if (known && Date.now() - known.at < CACHE_MS) return known.items;
  const data = (await fetchSource(source, false, params)) as { items?: FeedItem[] } | FeedItem[];
  const items = (Array.isArray(data) ? data : data?.items) ?? [];
  cache.set(key, { at: Date.now(), items });
  return items;
}

/** Todos los elementos de una categoría; los que la API no busca por sí sola se traen de las primeras páginas. */
export async function loadFeed(feed: Feed, sources: DataSource[], query: string): Promise<FeedItem[]> {
  const found = feed.sourceIds.flatMap((id) => sources.filter((s) => s.id === id));
  const lists = await Promise.all(
    found.flatMap((source) => {
      if (feed.remote) return [itemsOf(feed.remote(source, query))];
      return Array.from({ length: feed.pages ?? 1 }, (_, i) => itemsOf(source, { [PAGING_KEYS.page]: String(i + 1) }));
    }),
  );
  const seen = new Set<string>();
  return lists.flat().filter((item) => {
    const key = `${item.slug ?? item.enlace ?? ""}|${item.titulo ?? ""}`;
    return seen.has(key) ? false : (seen.add(key), true);
  });
}
