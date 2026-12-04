import type { UserRole } from "./types";

export const ROLE_OPTIONS: UserRole[] = ["designer", "dev", "superadmin"];

export const AVATAR_COLOR: Record<UserRole, string> = {
  superadmin: "bg-brand-secondary",
  dev: "bg-brand-accent-teal",
  designer: "bg-brand-accent-warm",
};

export const ROLE_BADGE: Record<UserRole, string> = {
  superadmin: "border-accent/30 bg-accent/10 text-accent",
  dev: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  designer: "border-brand-accent-warm/40 bg-brand-accent-warm/10 text-brand-accent-warm",
};

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
