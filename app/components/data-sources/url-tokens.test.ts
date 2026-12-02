import { describe, expect, it } from "vitest";
import { buildUrl, requestKey } from "./build-request";
import { expandTokens } from "./url-tokens";

const NEW_YEAR = new Date(2026, 0, 1);
const LAST_DAY = new Date(2026, 11, 31);

describe("expandTokens", () => {
  it("el día del año empieza en 1", () => {
    expect(expandTokens("/p/{dayOfYear}", NEW_YEAR)).toBe("/p/1");
    expect(expandTokens("/p/{dayOfYear}", LAST_DAY)).toBe("/p/365");
  });

  it("con un máximo da la vuelta", () => {
    expect(expandTokens("{dayOfYear:100}", LAST_DAY)).toBe("65");
  });

  it("escribe la fecha de hoy", () => {
    expect(expandTokens("{today}", new Date(2026, 9, 3))).toBe("2026-10-03");
  });

  it("el azar queda dentro del rango y se mantiene", () => {
    const first = expandTokens("{random:5-9}");
    expect(Number(first)).toBeGreaterThanOrEqual(5);
    expect(Number(first)).toBeLessThanOrEqual(9);
    expect(expandTokens("{random:5-9}")).toBe(first);
  });

  it("deja las claves desconocidas como estaban", () => {
    expect(expandTokens("{otra}", NEW_YEAR)).toBe("{otra}");
  });
});

describe("buildUrl", () => {
  it("cambia las claves en la ruta y en los parámetros", () => {
    const url = buildUrl({ url: "https://x.com/a/{dayOfYear}", query: [{ key: "d", value: "{today}" }] }, NEW_YEAR);
    expect(url).toBe("https://x.com/a/1?d=2026-01-01");
  });
});

describe("parámetros de la página ({param:x})", () => {
  it("escribe el parámetro en la URL", () => {
    expect(expandTokens("/pokemon/{param:id}", NEW_YEAR, { id: "25" })).toBe("/pokemon/25");
  });

  it("sin valor deja la clave como estaba", () => {
    expect(expandTokens("{param:id}", NEW_YEAR)).toBe("{param:id}");
  });

  it("buildUrl codifica el valor en la ruta y en la query", () => {
    const source = { url: "https://x.com/p/{param:slug}", query: [{ key: "q", value: "{param:slug}" }] };
    expect(buildUrl(source, NEW_YEAR, { slug: "a b" })).toBe("https://x.com/p/a%20b?q=a+b");
  });

  it("buildUrl no resuelve una URL a medias", () => {
    expect(buildUrl({ url: "https://x.com/p/{param:id}", query: [] }, NEW_YEAR, {})).toBeNull();
  });

  it("cada valor da una clave de caché distinta", () => {
    const source = { id: "a", name: "A", url: "https://x.com/p/{param:id}", method: "GET" as const, query: [], headers: [], transform: "", cache: { kind: "swr" as const, seconds: 0 } };
    expect(requestKey(source, { id: "1" })).not.toBe(requestKey(source, { id: "2" }));
  });
});

describe("buildBody (POST)", () => {
  it("manda los parámetros como cuerpo JSON con su tipo y no los pone en la URL", async () => {
    const { buildBody, buildUrl } = await import("./build-request");
    const source = { url: "https://x.test/api", method: "POST" as const, query: [{ key: "slug", value: "inicio" }, { key: "page", value: "2" }] };
    expect(buildBody(source)).toBe('{"slug":"inicio","page":2}');
    expect(buildUrl(source)).toBe("https://x.test/api");
  });
  it("un GET no lleva cuerpo", async () => {
    const { buildBody } = await import("./build-request");
    expect(buildBody({ method: "GET", query: [{ key: "a", value: "1" }] })).toBeUndefined();
  });
});

describe("{search} (caja de búsqueda de la sección)", () => {
  it("viaja en el cuerpo de un POST y es vacío si nadie escribió", async () => {
    const { buildBody } = await import("./build-request");
    const { pagingParams } = await import("./paging");
    const source = { method: "POST" as const, query: [{ key: "page", value: "{page}" }, { key: "search", value: "{search}" }] };
    expect(buildBody(source, new Date(), pagingParams({ page: 2, size: 10 }, "tránsito"))).toBe('{"page":2,"search":"tránsito"}');
    expect(buildBody(source, new Date(), pagingParams({ page: 1, size: 10 }))).toBe('{"page":1,"search":""}');
  });
  it("en una URL GET se codifica", () => {
    expect(buildUrl({ url: "https://x.test/api?q={search}", query: [] }, new Date(), { $query: "a b" })).toBe("https://x.test/api?q=a%20b");
  });
});

describe("{year} y {search:valor}", () => {
  it("el año de hoy", () => {
    expect(expandTokens("{year}", new Date(2026, 5, 1))).toBe("2026");
  });
  it("sin nada escrito usa el valor por defecto y lo escrito lo reemplaza", () => {
    const now = new Date(2026, 5, 1);
    expect(expandTokens("{search:year}", now)).toBe("2026");
    expect(expandTokens("{search:ley}", now)).toBe("ley");
    expect(expandTokens("{search:year}", now, { $query: "tránsito" })).toBe("tránsito");
  });
});
