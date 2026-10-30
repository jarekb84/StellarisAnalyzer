import type { Layer } from "@/domain/types";

export const num = (x: number | null | undefined) =>
  x === null || x === undefined ? "—" : Math.round(x).toLocaleString("en-US");

export const pct = (x: number | null | undefined, digits = 0) =>
  x === null || x === undefined ? "—" : `${(x * 100).toFixed(digits)}%`;

export const LAYER_LABEL: Record<Layer, string> = {
  hitpoints: "Hull",
  armor: "Armor",
  shields: "Shields",
};

export const LAYER_ICON: Record<Layer, string> = {
  hitpoints: "GFX_combat_stat_damage_hitpoints",
  armor: "GFX_combat_stat_damage_armor",
  shields: "GFX_combat_stat_damage_shields",
};

const REASONS: Record<string, string> = {
  no_more_enemies: "no enemies left (destroyed or fled)",
  we_disabled: "our side was disabled (e.g. starbase knocked out)",
  they_disabled: "their side was disabled (e.g. starbase knocked out)",
  we_escaped: "we escaped (emergency FTL)",
  they_escaped: "they escaped (emergency FTL)",
};

export const reasonLabel = (reason: string) =>
  REASONS[reason] ?? (reason ? reason.replaceAll("_", " ") : "unknown");
