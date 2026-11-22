/**
 * When a damage cell deserves colour. Efficiency is damage ÷ the weapon's base damage on that
 * layer: 100% is neutral, so only clear strengths and weaknesses are tinted.
 */

export type EffLevel = "great" | "good" | "poor" | "bad";

/** Strong past 115% (very, from 150%); weak under 85% (very, at 50% or less). */
export const EFF_GOOD = 1.15;
export const EFF_GREAT = 1.5;
export const EFF_POOR = 0.85;
export const EFF_BAD = 0.5;

export function effLevel(eff: number | null): EffLevel | null {
  if (eff === null) return null;
  if (eff >= EFF_GREAT) return "great";
  if (eff >= EFF_GOOD) return "good";
  if (eff <= EFF_BAD) return "bad";
  if (eff <= EFF_POOR) return "poor";
  return null;
}
