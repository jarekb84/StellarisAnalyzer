// What a damage cell shows for each "Show" choice: the value the eye lands on, and the share a
// bar under it stands for.
import { num, pct } from "./format";

export type Show = "raw" | "col" | "all" | "eff";

export interface CellValue {
  /** The cell's text. */
  main: string;
}

/**
 * A damage cell's text. `col` is the column's total (one layer, or all damage for Total),
 * `grand` all damage, `eff` the efficiency on that layer.
 */
export function cellValue(
  show: Show,
  dealt: number,
  col: number,
  grand: number,
  eff: number | null,
): CellValue {
  if (show === "raw") return { main: num(dealt) };
  if (show === "col") return { main: pct(dealt / (col || 1)) };
  if (show === "all") return { main: pct(dealt / (grand || 1)) };
  return { main: pct(eff) };
}
