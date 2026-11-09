/**
 * When a governor change is worth the eye. Values are weighted output a month (tiers.ts):
 * +10 alloys at S tier is 40. Thresholds in one place so the list only colours what calls
 * for a decision.
 */
import type { Level } from "@/features/planets/signals";

/** A better pick worth swapping for: tinted. */
export const SWAP_GAIN = 20;
/** A smaller improvement: coloured text only. */
export const SMALL_GAIN = 5;
/**
 * The reshuffle keeps a governor where they are unless moving gains more than this, so
 * near-ties don't shuffle everyone around.
 */
export const STAY_BONUS = 5;
/** Hiring from the pool costs unity once; a hire must beat this to be suggested. */
export const HIRE_COST = 20;

export function gainLevel(gain: number): Level | null {
  if (gain >= SWAP_GAIN) return "act";
  if (gain >= SMALL_GAIN) return "warn";
  return null;
}
