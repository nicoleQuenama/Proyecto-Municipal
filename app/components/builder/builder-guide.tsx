"use client";

import { Modal } from "../ui/modal";

interface BuilderGuideProps {
  onClose: () => void;
  onLoadPreset?: (templateId: "gamc-card" | "gamc-button") => void;
}

interface ShortcutRow {
  keys: string[];
  action: string;
}

const SELECTION_SHORTCUTS: ShortcutRow[] = [
  { keys: ["Ctrl", "Clic"], action: "Sumar o quitar piezas de la selección (también Shift + Clic)" },
  { keys: ["Ctrl", "A"], action: "Seleccionar todos los elementos del lienzo" },
  { keys: ["Ctrl", "D"], action: "Duplicar la selección (incluye lo que va dentro)" },
  { keys: ["Ctrl", "C / V"], action: "Copiar y pegar manteniendo el orden y contenedor" },
  { keys: ["Ctrl", "Z / Y"], action: "Deshacer o rehacer el último cambio" },
  { keys: ["Supr"], action: "Eliminar los elementos seleccionados" },
];

const MOVEMENT_SHORTCUTS: ShortcutRow[] = [
  { keys: ["Flechas"], action: "Mover 1 px con precisión" },
  { keys: ["Shift", "Flechas"], action: "Mover de a 10 px por pulsación" },
  { keys: ["Alt", "Soltar"], action: "Dejar sobre un contenedor en posición libre (sin casilla)" },
  { keys: ["Espacio", "Arrastrar"], action: "Mover la vista del lienzo (o usar el botón Mano)" },
  { keys: ["Ctrl", "Rueda"], action: "Acercar o alejar el zoom desde la posición del cursor" },
  { keys: ["Ctrl", "0"], action: "Ajustar y centrar el lienzo completo en la ventana" },
];

function KeyCombo({ keys }: { keys: string[] }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      {keys.map((key, idx) => (
        <span key={key} className="inline-flex items-center gap-1">
          {idx > 0 && <span className="text-[10px] text-ink-dim">+</span>}
          <kbd className="rounded border border-line bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink shadow-2xs">
            {key}
          </kbd>
        </span>
      ))}
    </span>
  );
}

/** Guía visual interactiva del constructor: explica cómo combinar piezas, atajos de teclado y tamaños reales. */
export function BuilderGuide({ onClose, onLoadPreset }: BuilderGuideProps) {
  return (
    <Modal label="Guía de uso y combinaciones del constructor" size="lg" onClose={onClose}>
      <div className="flex max-h-[82dvh] flex-col bg-panel text-ink">
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div>
            <h2 className="text-sm font-bold text-ink">Guía rápida: cómo combinar botones, piezas y atajos</h2>
            <p className="text-xs text-ink-dim">
              Aprende cómo armar tarjetas, acoplar elementos y usar combinaciones de teclado y ratón.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-canvas text-ink-dim hover:bg-hover hover:text-ink cursor-pointer"
          >
            ×
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* 1. Combinaciones de elementos (Recetas) */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold tracking-wider text-accent uppercase">
              1. Cómo combinar elementos en el lienzo
            </h3>
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-line bg-canvas/70 p-3.5 space-y-1.5">
                <h4 className="font-semibold text-ink">Armar una Tarjeta (Card) en grupo</h4>
                <p className="text-[11px] leading-relaxed text-ink-dim">
                  Agrega primero una <strong className="text-ink">Tarjeta Base</strong> o{" "}
                  <strong className="text-ink">Caja Contenedor</strong>. Luego arrastra encima un{" "}
                  <strong className="text-ink">Marco</strong>, <strong className="text-ink">Título</strong>,{" "}
                  <strong className="text-ink">Párrafo</strong> y <strong className="text-ink">Botón</strong>. Al
                  soltarlos encima quedan acoplados dentro y se mueven juntos.
                </p>
              </div>

              <div className="rounded-lg border border-line bg-canvas/70 p-3.5 space-y-1.5">
                <h4 className="font-semibold text-ink">Cargar fotos dentro de Marcos</h4>
                <p className="text-[11px] leading-relaxed text-ink-dim">
                  Usa <strong className="text-ink">Marco Circular</strong>,{" "}
                  <strong className="text-ink">Cuadrado</strong> o <strong className="text-ink">Rectangular</strong>.
                  Puedes arrastrar una imagen desde tu computadora directo encima del marco, o seleccionarlo y hacer otro
                  clic encima para subirla.
                </p>
              </div>

              <div className="rounded-lg border border-line bg-canvas/70 p-3.5 space-y-1.5">
                <h4 className="font-semibold text-ink">Tamaño propio vs. Sección completa</h4>
                <p className="text-[11px] leading-relaxed text-ink-dim">
                  Si eliges categoría <strong className="text-ink">Botones</strong> o{" "}
                  <strong className="text-ink">Tarjetas</strong> (o un ancho menor a 768 px), el componente conserva su
                  medida exacta en la página. Usa <strong className="text-ink">Secciones</strong> o{" "}
                  <strong className="text-ink">Hero</strong> para bloques de ancho completo.
                </p>
              </div>
            </div>
          </section>

          {/* 2. Combinaciones de teclado y raton */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold tracking-wider text-accent uppercase">
              2. Combinaciones de teclado y ratón
            </h3>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-lg border border-line bg-canvas/50 p-3 space-y-2">
                <h4 className="text-[11px] font-semibold text-ink-dim uppercase">Selección y edición</h4>
                <ul className="space-y-2">
                  {SELECTION_SHORTCUTS.map((row) => (
                    <li key={row.action} className="flex items-start justify-between gap-3">
                      <span className="text-[11px] text-ink/90 leading-snug">{row.action}</span>
                      <KeyCombo keys={row.keys} />
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-line bg-canvas/50 p-3 space-y-2">
                <h4 className="text-[11px] font-semibold text-ink-dim uppercase">Movimiento, acople y vista</h4>
                <ul className="space-y-2">
                  {MOVEMENT_SHORTCUTS.map((row) => (
                    <li key={row.action} className="flex items-start justify-between gap-3">
                      <span className="text-[11px] text-ink/90 leading-snug">{row.action}</span>
                      <KeyCombo keys={row.keys} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* 3. Ejemplos listos para cargar y explorar */}
          {onLoadPreset && (
            <section className="rounded-lg border border-accent/30 bg-accent/5 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h4 className="font-semibold text-ink">¿Prefieres partir desde un ejemplo armado?</h4>
                <p className="text-[11px] text-ink-dim">
                  Carga una estructura acoplada con los colores institucionales GAMC (reemplaza el lienzo actual, pero
                  puedes deshacer con Ctrl + Z).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onLoadPreset("gamc-card");
                    onClose();
                  }}
                  className="h-8 rounded-lg border border-accent bg-accent/15 px-3 text-[11px] font-semibold text-accent hover:bg-accent hover:text-white cursor-pointer transition-colors"
                >
                  Cargar ejemplo de Tarjeta GAMC
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLoadPreset("gamc-button");
                    onClose();
                  }}
                  className="h-8 rounded-lg border border-line bg-canvas px-3 text-[11px] font-medium text-ink hover:border-accent hover:text-accent cursor-pointer transition-colors"
                >
                  Cargar ejemplo de Botón (180×52)
                </button>
              </div>
            </section>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-line bg-panel px-5 py-3 text-xs">
          <span className="text-[11px] text-ink-dim">
            Puedes abrir esta guía en cualquier momento con el botón <strong className="text-ink">? Guía</strong> o
            pulsando <kbd className="rounded border border-line bg-canvas px-1 py-0.5 font-mono text-[10px]">?</kbd>.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:bg-accent/90 cursor-pointer"
          >
            Entendido
          </button>
        </footer>
      </div>
    </Modal>
  );
}
