"use client";

import type { ReactNode } from "react";
import { useAuth } from "../auth/auth-context";
import { canManageGlobalDesign } from "../auth/global-design";
import { PaletteSelect } from "../section-colors/palette-select";
import { useSite } from "../site/site-context";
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

/** Paleta institucional oficial del GAMC para diseño y estandarización visual (respaldo si no hay variables cargadas). */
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

/**
 * Un color con acceso directo a la paleta institucional del proyecto (`site.variables` o `GAMC_BRAND_PALETTE`).
 * Si `brandRequired` está activo y el usuario no gestiona globales, restringe la selección a los colores institucionales.
 */
export function ColorField({
  label,
  value,
  onChange,
  gradient,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  gradient?: boolean;
}) {
  const { variables, brandRequired } = useSite();
  const { currentUser } = useAuth();
  const canManageGlobals = canManageGlobalDesign(currentUser);

  const colorVars = variables.filter((v) => v.kind === "color");
  const palette =
    colorVars.length > 0
      ? colorVars.map((v) => ({ name: v.name, value: v.value }))
      : GAMC_BRAND_PALETTE.map((c) => ({ name: c.name, value: c.hex }));
  const restrictToPalette = !canManageGlobals && !!brandRequired && palette.length > 0;
  const normalized = value.trim().toLowerCase();

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] text-ink-dim">{label}</span>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Paleta institucional para ${label}`}>
        {palette.map((c) => {
          const active = normalized === c.value.trim().toLowerCase();
          return (
            <button
              key={`${c.name}:${c.value}`}
              type="button"
              title={`${c.name} · ${c.value}`}
              aria-label={`${c.name} (${c.value})`}
              aria-pressed={active}
              onClick={() => onChange(c.value)}
              className={`h-5 w-5 rounded-md border transition-transform hover:scale-110 cursor-pointer ${
                active ? "border-white ring-2 ring-accent" : "border-line/80"
              }`}
              style={{ backgroundColor: c.value }}
            />
          );
        })}
        {gradient && (
          <button
            type="button"
            title="Sin relleno (transparente)"
            aria-label="Sin relleno (transparente)"
            aria-pressed={normalized === "transparent"}
            onClick={() => onChange("transparent")}
            className={`flex h-5 w-5 items-center justify-center rounded-md border text-[10px] text-ink-dim transition-transform hover:scale-110 cursor-pointer ${
              normalized === "transparent" ? "border-accent ring-2 ring-accent" : "border-line/80 bg-canvas"
            }`}
          >
            ∅
          </button>
        )}
      </div>

      {restrictToPalette ? (
        <div className="flex flex-col gap-1">
          <PaletteSelect options={palette} value={value} onChange={onChange} />
          <span className="text-[10px] text-ink-dim/80">
            Uso de marca obligatorio: colores institucionales.
          </span>
        </div>
      ) : (
        <ColorInput label={label} value={value} onChange={onChange} gradient={gradient} />
      )}
    </div>
  );
}
