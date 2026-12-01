// What a damage cell shows for each "Show" choice: the value the eye lands on, a share beside
// it for the combined choices, and the share a bar under it stands for.
import { num, pct } from "./format";

/** Damage, damage with its share (of the column or of all), a share alone, or efficiency. */
export type Show = "raw" | "rawCol" | "rawAll" | "col" | "all" | "eff";

export const SHOWS: [Show, string, string][] = [
  ["raw", "Damage", "Damage dealt"],
  [
    "rawCol",
    "Damage + % col",
    "Damage dealt, and beside it this row's share of the column (all hull, armor or shields damage)",
  ],
  [
    "rawAll",
    "Damage + % all",
    "Damage dealt, and beside it this row's share of all damage, every layer together",
  ],
  [
    "col",
    "% of column",
    "Share of the column: this row's part of all hull (or armor, shields) damage",
  ],
  ["all", "% of all", "Share of all damage, every layer together"],
  ["eff", "Efficiency", "Damage ÷ the weapon's base damage on that layer (100%: neutral)"],
];

export interface CellValue {
  /** The cell's main text. */
  main: string;
  /** A share shown small beside it (the combined choices). */
  share?: string;
  /** The share a bar under the cell shows (0–1); none for efficiency, which isn't a share. */
  bar?: number;
}

/** A share as a whole percent; a share too small to round up shows as "<1%". */
const sharePct = (x: number) => (x > 0 && x < 0.005 ? "<1%" : pct(x));

/**
 * A damage cell. `col` is the column's total (one layer, or all damage for Total), `grand`
 * all damage, `eff` the efficiency on that layer. Plain damage still has a bar: its share of
 * the column.
 */
export function cellValue(
  show: Show,
  dealt: number,
  col: number,
  grand: number,
  eff: number | null,
): CellValue {
  const ofCol = dealt / (col || 1);
  const ofAll = dealt / (grand || 1);
  switch (show) {
    case "raw":
      return { main: num(dealt), bar: ofCol };
    case "rawCol":
      return { main: num(dealt), share: sharePct(ofCol), bar: ofCol };
    case "rawAll":
      return { main: num(dealt), share: sharePct(ofAll), bar: ofAll };
    case "col":
      return { main: sharePct(ofCol), bar: ofCol };
    case "all":
      return { main: sharePct(ofAll), bar: ofAll };
    case "eff":
      return { main: pct(eff) };
  }
}
