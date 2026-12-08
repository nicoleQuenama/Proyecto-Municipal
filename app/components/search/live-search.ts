import type { DataSource } from "../data-sources/types";
import type { LinkTarget } from "../navigation/types";
import type { Page } from "../site/types";
import { FEEDS, loadFeed, type FeedItem, type LiveCategory } from "./live-feeds";
import { searchMunicipalContent } from "./search-engine";
import type { SiteState } from "../site/types";

export interface LiveHit {
  id: string;
  category: LiveCategory;
  title: string;
  description: string;
  target: LinkTarget | null;
}

const MAX_PER_CATEGORY = 4;

/** Sin tildes ni mayúsculas: «tramite» encuentra «Trámite». */
const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const pageNamed = (pages: Page[], name: string) => pages.find((page) => page.name === name);

/** A dónde lleva un resultado: la página dinámica del portal si la tiene, o su enlace. */
function targetOf(item: FeedItem, pages: Page[]): LinkTarget | null {
  const official = pageNamed(pages, "Sección oficial");
  if (item.ep && item.slug && official) return { kind: "page", pageId: official.id, params: { ep: item.ep, slug: item.slug } };
  const news = pageNamed(pages, "Noticia");
  const newsSlug = item.slug || /\/noticias\/([^/?#]+)/.exec(item.enlace ?? "")?.[1];
  if (newsSlug && news) return { kind: "page", pageId: news.id, params: { slug: newsSlug } };
  return item.enlace ? { kind: "external", url: item.enlace, newTab: true } : null;
}

const hitOf = (category: LiveCategory, item: FeedItem, index: number, pages: Page[]): LiveHit => ({
  id: `${category}-${index}-${item.slug ?? item.enlace ?? item.titulo}`,
  category,
  title: item.titulo || item.etiqueta || "",
  description: [item.etiqueta && item.titulo ? item.etiqueta : item.kicker, item.texto].filter(Boolean).join(" · "),
  target: targetOf(item, pages),
});

const matches = (item: FeedItem, query: string) => plain([item.titulo, item.texto, item.kicker, item.etiqueta].join(" ")).includes(query);

/** Los trámites del catálogo municipal (páginas del sitio), como resultados de «Trámites». */
function procedures(site: SiteState, query: string): LiveHit[] {
  return searchMunicipalContent(site, query)
    // Solo el catálogo de trámites; no el texto suelto de las páginas del editor («Encontrado en: …»).
    // Un trámite sin página a la que llevar no se ofrece: el clic no haría nada.
    .filter((hit) => hit.category === "Trámite" && Boolean(hit.pageId) && !hit.description.startsWith("Encontrado en"))
    .map((hit) => ({
      id: hit.id,
      category: "Trámites" as const,
      title: hit.title,
      description: hit.description,
      target: hit.pageId ? ({ kind: "page", pageId: hit.pageId } as LinkTarget) : null,
    }));
}

/** Busca en todas las categorías a la vez; una que falla no tumba a las demás. */
export async function liveSearch(site: SiteState, sources: DataSource[], text: string): Promise<LiveHit[]> {
  const query = plain(text.trim());
  if (query.length < 2) return [];
  const groups = await Promise.all(
    FEEDS.map(async (feed) => {
      const items = await loadFeed(feed, sources, text.trim()).catch(() => []);
      const shown = feed.remote ? items : items.filter((item) => matches(item, query));
      return shown.slice(0, MAX_PER_CATEGORY).map((item, i) => hitOf(feed.category, item, i, site.pages));
    }),
  );
  return [...groups.flat(), ...procedures(site, text.trim()).slice(0, MAX_PER_CATEGORY)].filter((hit) => hit.title);
}
