/** Avisos que una interacción muestra encima de la página: notificaciones (toast) y diálogos con botón. */

export type NoticeTone = "info" | "success" | "warning" | "error";
export type NoticePlace = "top" | "bottom" | "top-right" | "bottom-right";

export const MAX_NOTICE_SECONDS = 30;

export const TONE_LABELS: Record<NoticeTone, string> = { info: "Información", success: "Éxito", warning: "Aviso", error: "Error" };
export const PLACE_LABELS: Record<NoticePlace, string> = {
  top: "Arriba al centro",
  bottom: "Abajo al centro",
  "top-right": "Arriba a la derecha",
  "bottom-right": "Abajo a la derecha",
};

const TONE_COLORS: Record<NoticeTone, string> = { info: "#2563eb", success: "#16a34a", warning: "#d97706", error: "#dc2626" };

/** Dónde se ancla el aviso en la ventana. */
export const PLACE_STYLES: Record<NoticePlace, Record<string, string>> = {
  top: { top: "20px", left: "50%", transform: "translateX(-50%)" },
  bottom: { bottom: "20px", left: "50%", transform: "translateX(-50%)" },
  "top-right": { top: "20px", right: "20px" },
  "bottom-right": { bottom: "20px", right: "20px" },
};

const el = (styles: Record<string, string>, text?: string) => {
  const node = document.createElement("div");
  Object.assign(node.style, styles);
  if (text !== undefined) node.textContent = text;
  return node;
};

/** Una notificación que se va sola a los `seconds` segundos; devuelve el nodo para poder quitarla antes. */
export interface ToastExtras {
  /** Miniatura a la izquierda del mensaje. */
  image?: string;
  /** Enlace bajo el mensaje (solo http, https o mailto). */
  url?: string;
  label?: string;
}

const SAFE_URL = /^(https?:|mailto:)/i;

export function showToast(message: string, tone: NoticeTone, place: NoticePlace, seconds: number, extras: ToastExtras = {}): HTMLElement {
  const toast = el(
    {
      position: "fixed", zIndex: "2147483000", maxWidth: "min(380px, 92vw)", padding: "14px 18px 17px", borderRadius: "14px", overflow: "hidden",
      background: "#ffffff", color: "#0f172a", fontFamily: "inherit", fontSize: "15px", fontWeight: "500", border: "1px solid #e2e8f0",
      borderLeft: `5px solid ${TONE_COLORS[tone]}`, boxShadow: "0 18px 40px -12px rgba(15,23,42,.35), 0 2px 6px rgba(15,23,42,.08)",
      opacity: "0", translate: "0 12px", transition: "opacity .3s ease, translate .3s cubic-bezier(.2,.7,.2,1)", ...PLACE_STYLES[place],
    },
    extras.image || extras.url ? undefined : message,
  );
  toast.setAttribute("role", "status");
  if (extras.image || extras.url) fillRichToast(toast, message, extras);
  document.body.append(toast);
  addProgress(toast, seconds, TONE_COLORS[tone]);
  requestAnimationFrame(() => Object.assign(toast.style, { opacity: "1", translate: "0 0" }));
  const close = () => {
    toast.style.opacity = "0";
    toast.style.translate = "0 8px";
    setTimeout(() => toast.remove(), 260);
  };
  // Con enlace o imagen la persona necesita tiempo: no se va mientras el puntero esté encima.
  let hover = false;
  toast.addEventListener("pointerenter", () => (hover = true));
  toast.addEventListener("pointerleave", () => (hover = false));
  const tick = () => (hover ? setTimeout(tick, 500) : close());
  setTimeout(tick, Math.min(MAX_NOTICE_SECONDS, Math.max(0.5, seconds)) * 1000);
  toast.querySelector<HTMLElement>("[data-toast-close]")?.addEventListener("click", close);
  return toast;
}

/** La barra del borde inferior que se vacía mientras corre el tiempo del aviso. */
function addProgress(toast: HTMLElement, seconds: number, color: string) {
  const total = Math.min(MAX_NOTICE_SECONDS, Math.max(0.5, seconds));
  const bar = el({ position: "absolute", left: "0", bottom: "0", height: "3px", width: "100%", background: color, opacity: ".55", transition: `width ${total}s linear` });
  toast.append(bar);
  requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.width = "0%")));
}

/** El contenido de un aviso con imagen y/o enlace: miniatura, mensaje, enlace y botón de cerrar. */
function fillRichToast(toast: HTMLElement, message: string, { image, url, label }: ToastExtras) {
  toast.style.display = "flex";
  toast.style.gap = "12px";
  toast.style.alignItems = "flex-start";
  toast.style.paddingRight = "34px";
  if (image && SAFE_URL.test(image)) {
    const thumb = document.createElement("img");
    thumb.src = image;
    thumb.alt = "";
    Object.assign(thumb.style, { width: "76px", height: "76px", objectFit: "cover", borderRadius: "10px", flex: "none" });
    toast.append(thumb);
  }
  const text = el({ lineHeight: "1.45" });
  text.append(el({}, message));
  if (url && SAFE_URL.test(url)) {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = label || "Ver más";
    Object.assign(link.style, { display: "inline-block", marginTop: "10px", padding: "7px 14px", borderRadius: "8px", background: "#00A7D6", color: "#fff", fontSize: "13px", fontWeight: "600", textDecoration: "none" });
    text.append(link);
  }
  const close = document.createElement("button");
  close.setAttribute("data-toast-close", "");
  close.setAttribute("aria-label", "Cerrar aviso");
  close.textContent = "×";
  Object.assign(close.style, { position: "absolute", top: "6px", right: "10px", border: "0", background: "transparent", color: "#64748b", fontSize: "22px", lineHeight: "1", cursor: "pointer" });
  toast.append(text, close);
}

/** Un diálogo centrado con título, mensaje y un botón que lo cierra (también al pulsar fuera o Escape). */
export function showDialog(title: string, message: string, button: string): HTMLElement {
  const backdrop = el({ position: "fixed", inset: "0", zIndex: "2147483000", display: "grid", placeItems: "center", background: "rgba(0,0,0,.55)" });
  const box = el({
    width: "min(420px, 90vw)", padding: "24px", borderRadius: "14px", background: "#fff", color: "#111827",
    font: "14px system-ui, sans-serif", boxShadow: "0 20px 50px rgba(0,0,0,.4)",
  });
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  const heading = el({ font: "600 18px system-ui, sans-serif", marginBottom: "8px" }, title);
  const body = el({ lineHeight: "1.5", marginBottom: "20px" }, message);
  const close = document.createElement("button");
  Object.assign(close.style, { padding: "8px 18px", borderRadius: "8px", border: "0", background: "#111827", color: "#fff", cursor: "pointer", font: "inherit" });
  close.textContent = button || "Aceptar";

  const done = () => {
    backdrop.remove();
    window.removeEventListener("keydown", onKey);
  };
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && done();
  close.addEventListener("click", done);
  backdrop.addEventListener("click", (e) => e.target === backdrop && done());
  window.addEventListener("keydown", onKey);

  box.append(heading, body, close);
  backdrop.append(box);
  document.body.append(backdrop);
  close.focus();
  return backdrop;
}
