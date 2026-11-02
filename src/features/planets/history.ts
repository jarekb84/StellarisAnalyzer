// Trends across snapshots: a value's series per planet, and which snapshot to compare with.
import type { PlanetRecord, PlanetSnapshot } from "./types";

export interface Point {
  date: string;
  value: number;
}

/** "2323.12.17" → years as a decimal (2323.96). */
export function gameYears(date: string): number {
  const [y = 0, m = 1, d = 1] = date.split(".").map(Number);
  return y + (m - 1) / 12 + (d - 1) / 365;
}

export type CompareMode = "previous" | "1y" | "5y" | "first";

export const COMPARE_MODES: [CompareMode, string][] = [
  ["previous", "previous import"],
  ["1y", "~1 year ago"],
  ["5y", "~5 years ago"],
  ["first", "first import"],
];

/**
 * The snapshot to compare `current` with. For "1y"/"5y": the newest one at least that
 * long before, or else the oldest one (so a short history still compares with something).
 */
export function compareWith(
  snaps: PlanetSnapshot[],
  current: PlanetSnapshot,
  mode: CompareMode,
): PlanetSnapshot | null {
  const older = snaps
    .filter((s) => s.gameDate < current.gameDate)
    .sort((a, b) => b.gameDate.localeCompare(a.gameDate));
  if (!older.length) return null;
  if (mode === "previous") return older[0] ?? null;
  if (mode === "first") return older[older.length - 1] ?? null;
  const years = mode === "1y" ? 1 : 5;
  const now = gameYears(current.gameDate);
  return (
    older.find((s) => now - gameYears(s.gameDate) >= years - 0.05) ??
    older[older.length - 1] ??
    null
  );
}

/** One planet's value over every snapshot it appears in, oldest first. */
export function series(
  snaps: PlanetSnapshot[],
  planetId: string,
  value: (p: PlanetRecord) => number | null,
): Point[] {
  const out: Point[] = [];
  for (const s of [...snaps].sort((a, b) => a.gameDate.localeCompare(b.gameDate))) {
    const p = s.planets.find((x) => x.planetId === planetId);
    const v = p ? value(p) : null;
    if (v !== null && Number.isFinite(v)) out.push({ date: s.gameDate, value: v });
  }
  return out;
}
