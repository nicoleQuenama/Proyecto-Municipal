import { preludeOf } from "../functions/scope";
import { API_BRIDGE } from "./api-bridge";
import { captureBridge } from "./capture-bridge";
import { safeTranspile } from "./transpile";
import { importMapOf } from "../libraries/library-url";
import { rootVariablesCss, themeCss } from "../styles/css-variables";
import type { Variable } from "../styles/types";
import type { CodeSource, Library, SharedFunction } from "../site/types";
import { CLEAR_MESSAGE, ELEMENT_MESSAGE, HIGHLIGHT_MESSAGE, LOG_MESSAGE, SIZE_MESSAGE } from "./messages";

export { SIZE_MESSAGE };

/** Lo del proyecto que el código de un bloque también puede usar. */
export interface SharedAssets {
  variables: Variable[];
  /** El CSS de todo el sitio. */
  globalCss: string;
  /** Las funciones reutilizables que valen para este bloque. */
  functions: SharedFunction[];
}

/**
 * Avisa a la página de cuánto mide el contenido para que el iframe se ajuste. Se mide el `body`, no el `html`:
 * `documentElement.scrollHeight` nunca baja de la altura del propio iframe, así que un iframe que llegó a ser más
 * alto que su contenido (o que fue redimensionado) no volvería a encogerse y dejaría un hueco vacío debajo.
 */
const SIZE_REPORTER = `
(() => {
  const report = () => {
    const body = document.body;
    if (!body) return;
    let maxBottom = 0;
    for (let i = 0; i < body.children.length; i++) {
      const child = body.children[i];
      if (child.tagName === "SCRIPT" || child.tagName === "STYLE") continue;
      const b = child.offsetTop + child.offsetHeight;
      if (b > maxBottom) maxBottom = b;
    }
    const style = window.getComputedStyle(body);
    const pb = parseFloat(style.paddingBottom) || 0;
    const mb = parseFloat(style.marginBottom) || 0;
    const contentHeight = Math.ceil(Math.max(maxBottom + pb + mb, body.offsetHeight, body.scrollHeight));
    if (contentHeight > 0) {
      parent.postMessage({ type: "${SIZE_MESSAGE}", height: contentHeight }, "*");
    }
  };
  if (document.body) {
    new ResizeObserver(report).observe(document.body);
  }
  addEventListener("load", report);
  report();
})();
`;

/** Todo lo que el codigo escribe en la consola (y sus errores) vuelve al editor. */
const CONSOLE_BRIDGE = `
(() => {
  const send = (level, args) => {
    try {
      const parts = Array.from(args, (value) => {
        if (typeof value === "string") return value;
        if (value instanceof Error) return value.stack || value.message;
        if (typeof value === "function") return "[Function " + (value.name || "anonima") + "]";
        if (value === null) return "null";
        if (value === undefined) return "undefined";
        if (typeof value === "object") {
          if (value instanceof Element) return "<" + value.tagName.toLowerCase() + ">";
          try { return JSON.stringify(value); } catch { return String(value); }
        }
        return String(value);
      });
      parent.postMessage({ type: "${LOG_MESSAGE}", level, text: parts.join(" "), at: Date.now() }, "*");
    } catch {}
  };
  for (const level of ["log", "info", "warn", "error", "debug"]) {
    const original = console[level].bind(console);
    console[level] = (...args) => { send(level, args); original(...args); };
  }
  addEventListener("error", (event) => {
    const message = event.message || (event.error && event.error.message) || "Error";
    const where = event.filename ? " (" + event.filename + ":" + event.lineno + ":" + event.colno + ")" : "";
    send("error", [message + where]);
  });
  addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    send("error", ["Promesa rechazada: " + (reason && reason.stack ? reason.stack : String(reason))]);
  });
})();
`;

/**
 * Deja senalar elementos en la vista previa y resaltarlos desde el editor. Cada elemento se identifica por su
 * posicion (`0,2,1`), que el editor traduce a las lineas del HTML que lo dibujan.
 */
const INSPECTOR_BRIDGE = `
(() => {
  const pathOf = (element) => {
    const parts = [];
    let node = element;
    while (node && node !== document.body) {
      const parent = node.parentElement;
      if (!parent) break;
      parts.unshift(Array.prototype.indexOf.call(parent.children, node));
      node = parent;
    }
    return parts.join(",");
  };
  const find = (path) => {
    let element = document.body;
    if (!path) return null;
    for (const part of path.split(",")) {
      if (!part) continue;
      element = element.children[Number(part)];
      if (!element) return null;
    }
    return element;
  };
  // El resaltado son cajas superpuestas (no cambian el estilo del elemento): se dibujan sobre él con su etiqueta.
  const layer = document.createElement("div");
  layer.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none";
  document.documentElement.appendChild(layer);
  let marked = [];
  let markedKind = "hover";
  const labelOf = (element) => {
    const cls = typeof element.className === "string" ? element.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2).join(".") : "";
    return element.tagName.toLowerCase() + (element.id ? "#" + element.id : "") + (cls ? "." + cls : "");
  };
  const render = () => {
    layer.textContent = "";
    for (const element of marked) {
      const rect = element.getBoundingClientRect();
      const box = document.createElement("div");
      const solid = markedKind === "select";
      box.style.cssText =
        "position:absolute;box-sizing:border-box;border-radius:2px;" +
        "left:" + (rect.left + scrollX) + "px;top:" + (rect.top + scrollY) + "px;width:" + rect.width + "px;height:" + rect.height + "px;" +
        "outline:2px " + (solid ? "solid" : "dashed") + " #6366f1;outline-offset:-1px;background:rgba(99,102,241," + (solid ? "0.22" : "0.16") + ")";
      const tag = document.createElement("span");
      tag.textContent = labelOf(element) + " · " + Math.round(rect.width) + "×" + Math.round(rect.height);
      tag.style.cssText =
        "position:absolute;left:0;bottom:100%;white-space:nowrap;font:600 10px/1 ui-monospace,monospace;color:#fff;background:#6366f1;padding:2px 5px;border-radius:3px 3px 0 0";
      if (rect.top + scrollY < 16) tag.style.cssText += ";bottom:auto;top:0";
      box.appendChild(tag);
      layer.appendChild(box);
    }
  };
  const show = (elements, kind) => {
    marked = elements;
    markedKind = kind;
    render();
  };
  const unpaint = () => show([], "hover");
  new ResizeObserver(render).observe(document.documentElement);
  addEventListener("scroll", render, true);
  let hovered = null;
  const notify = (action, element) => {
    parent.postMessage({
      type: "${ELEMENT_MESSAGE}",
      action,
      path: element ? pathOf(element) : "",
      tag: element ? element.tagName.toLowerCase() : undefined,
      html: element ? element.outerHTML.slice(0, 4000) : undefined,
    }, "*");
  };
  document.addEventListener("pointermove", (event) => {
    const element = event.target instanceof Element && event.target !== document.body ? event.target : null;
    if (element === hovered) return;
    hovered = element;
    if (element) notify("hover", element);
    else notify("leave", null);
  }, true);
  document.addEventListener("pointerleave", () => {
    hovered = null;
    notify("leave", null);
  }, true);
  document.addEventListener("click", (event) => {
    const element = event.target instanceof Element && event.target !== document.body ? event.target : null;
    if (!element) return;
    show([element], "select");
    notify("select", element);
  }, true);
  addEventListener("message", (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "${CLEAR_MESSAGE}") { unpaint(); return; }
    if (data.type !== "${HIGHLIGHT_MESSAGE}") return;
    unpaint();
    const kind = data.kind === "select" ? "select" : "hover";
    if (data.selector) {
      let matches = [];
      try { matches = Array.from(document.querySelectorAll(data.selector)); } catch {}
      show(matches, kind);
      return;
    }
    if (data.path) {
      const element = find(data.path);
      if (element) {
        show([element], kind);
      }
    }
  });
})();
`;

/**
 * La tipografía del sitio (Geist): el iframe no hereda las fuentes de la página que lo contiene, y sin esto el texto
 * saldría con la del navegador (serif) y los botones y campos con la del sistema. El CSS del usuario va después y manda.
 */
const PAGE_FONT_URL = "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&display=swap";
const PAGE_FONT_CSS = `:where(html, body) { font-family: "Geist", system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; }
:where(button, input, select, textarea) { font-family: inherit; }
:where(svg text) { font-family: inherit; }`;

/** Evita que el contenido del usuario cierre antes de tiempo la etiqueta que lo contiene. */
const inside = (tag: "script" | "style", content: string) =>
  content.replace(new RegExp(`</${tag}`, "gi"), `<\/${tag}`);

/** El documento completo que se carga en el iframe: HTML, CSS, JS, Tailwind y las librerías del proyecto. */
export function buildSrcDoc(code: CodeSource, libraries: Library[], origin: string, shared: SharedAssets, inspect = true): string {
  const importMap = JSON.stringify(importMapOf(libraries, origin));
  // Con Tailwind las variables entran por `@theme` (dan clases como `bg-primario`); sin él, como variables CSS.
  const variables = code.tailwind ? themeCss(shared.variables) : rootVariablesCss(shared.variables);

  return `<!doctype html>
<html data-page-id>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${PAGE_FONT_URL}">
<script>${inside("script", CONSOLE_BRIDGE)}</script>
<script>${API_BRIDGE}</script>
${code.tailwind ? `<script src="${origin}/api/vendor/tailwind"></script>` : ""}
<script type="importmap">${inside("script", importMap)}</script>
<style${code.tailwind ? ' type="text/tailwindcss"' : ""}>
html, body { margin: 0; height: auto !important; min-height: 0 !important; overflow: hidden; }
${PAGE_FONT_CSS}
${variables}
${inside("style", shared.globalCss)}
${inside("style", code.css)}
</style>
</head>
<body data-site-page>
${code.html}
${inspect ? `<script>${inside("script", INSPECTOR_BRIDGE)}</script>` : ""}
<script>${captureBridge(origin)}</script>
<script type="module">
${inside("script", safeTranspile(`${preludeOf(shared.functions)}\n${code.js}`))}
</script>
<script>${SIZE_REPORTER}</script>
</body>
</html>`;
}
