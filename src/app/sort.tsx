// Sorting for every table: one comparison (numbers by value, text A–Z with numbers in order),
// the click-to-sort state, and the header button that shows the direction.
import { type ReactNode, useState } from "react";

export interface SortState {
  key: string;
  desc: boolean;
}

export type SortValue = number | string;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Numbers by value; text A–Z ignoring case and accents, "Planet 9" before "Planet 10". */
export function compareValues(x: SortValue, y: SortValue): number {
  return typeof x === "number" && typeof y === "number"
    ? x - y
    : collator.compare(String(x), String(y));
}

/** A sorted copy, or the list itself when there's nothing to sort by. */
export function sortRows<T>(
  rows: readonly T[],
  by: ((row: T) => SortValue) | undefined,
  sort: SortState | null,
): readonly T[] {
  if (!by || !sort) return rows;
  return [...rows].sort((a, b) => (sort.desc ? -1 : 1) * compareValues(by(a), by(b)));
}

/**
 * Which column a table sorts by. Clicking a new column sorts it `desc` first (biggest first
 * for numbers; pass false for text); clicking it again flips the direction.
 */
export function useSort(
  initial: SortState | null = null,
): [SortState | null, (key: string, desc?: boolean) => void] {
  const [sort, setSort] = useState<SortState | null>(initial);
  const toggle = (key: string, desc = true) =>
    setSort((s) => (s?.key === key ? { key, desc: !s.desc } : { key, desc }));
  return [sort, toggle];
}

/** A sortable header's label, with ▾ or ▴ when it's the column sorted by. */
export function SortButton({
  sort,
  col,
  onSort,
  children,
}: {
  sort: SortState | null;
  col: string;
  onSort: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="th-sort" onClick={onSort}>
      {children}
      {sort?.key === col ? (sort.desc ? " ▾" : " ▴") : ""}
    </button>
  );
}
