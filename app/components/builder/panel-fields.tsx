import type { ReactNode } from "react";
import { ColorInput } from "../ui/color-input";

/** Estilo común de los campos de texto y selectores del panel. */
export const inputClass =
  "h-8 w-full rounded-md border border-line bg-canvas px-2 text-xs text-ink outline-none focus:border-accent [&>option]:bg-panel";

export const actionButton = "h-8 rounded-md border border-line px-2 text-xs hover:bg-hover";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-[11px] text-ink-dim">
      {label}
      {children}
    </label>
  );
}

/** Paleta institucional oficial del GAMC para diseño y estandarización visual. */
export const GAMC_BRAND_PALETTE = [
  { name: "Celeste Institucional", hex: "#00A7D6" },
  { name: "Celeste Hover", hex: "#008BB3" },
  { name: "Celeste Claro", hex: "#34C3E8" },
  { name: "Celeste Suave / Tint", hex: "#E6F6FB" },
  { name: "Morado Secundario", hex: "#462D81" },
  { name: "Morado Claro", hex: "#695CA8" },
  { name: "Naranja Acento", hex: "#F47B38" },
  { name: "Verde Ciudad Jardín", hex: "#0DA593" },
  { name: "Blanco Institucional", hex: "#FFFFFF" },
  { name: "Gris Superficie", hex: "#F8FAFC" },
  { name: "Borde Sutil", hex: "#E2E8F0" },
  { name: "Texto Principal", hex: "#0F172A" },
  { name: "Texto Secundario", hex: "#475569" },
] as const;

/** Un color con su campo de texto y atajos a la paleta institucional GAMC. */
export function ColorField({ label, value, onChange, gradient }: { label: string; value: string; onChange: (v: string) => void; gradient?: boolean }) {
  return (
    <Field label={label}>
      <ColorInput label={label} value={value} onChange={onChange} gradient={gradient} />
      <div className="mt-1 flex flex-col gap-1">
        <span className="text-[10px] text-ink-dim">Paleta institucional GAMC:</span>
        <div className="flex flex-wrap gap-1">
          {GAMC_BRAND_PALETTE.map((c) => {
            const isSelected = value.toLowerCase() === c.hex.toLowerCase();
            return (
              <button
                key={c.hex}
                type="button"
                title={`${c.name} (${c.hex})`}
                onClick={() => onChange(c.hex)}
                className={`h-4.5 w-4.5 rounded-sm border transition-transform hover:scale-115 cursor-pointer ${
                  isSelected ? "border-white ring-2 ring-accent" : "border-line/70"
                }`}
                style={{ backgroundColor: c.hex }}
              />
            );
          })}
        </div>
      </div>
    </Field>
  );
}
