// The Allocation tab's legend: each group's colour, and its count and share of every measure
// the donuts chart. Each measure is a value and its share side by side under one header (the
// value right-aligned, the share left-aligned against it); any header sorts the groups, and
// the donuts follow the same order.
import { SortButton, type SortState, type SortValue } from "@/app/sort";
import type { PlanetRow } from "./actions";
import { OTHER } from "./allocation";
import { pct } from "./allocFormat";
import { slotClass } from "./Donut";
import { type PlanetGroup, sumOf } from "./grouping";

/** What a donut charts: a value per planet, the unit under its total, and its format. */
export interface Measure {
  key: string;
  title: string;
  value: (r: PlanetRow) => number;
  unit: string;
  format: (n: number) => string;
}

/** The legend's sort key for a group: its name, or its total of a measure. */
export function legendSortValue(measures: Measure[], key: string) {
  const f = measures.find((m) => m.key === key)?.value;
  return (g: PlanetGroup): SortValue => (f ? sumOf(g.rows, f) : g.label);
}

export function AllocLegend({
  groups,
  slots,
  measures,
  totals,
  heading,
  sort,
  onSort,
}: {
  /** Already in the legend's sort order. */
  groups: readonly PlanetGroup[];
  slots: ReadonlyMap<string, number>;
  measures: Measure[];
  totals: number[];
  heading: string;
  sort: SortState | null;
  onSort: (key: string, desc?: boolean) => void;
}) {
  return (
    <table className="mini alloc-legend">
      <thead>
        <tr>
          <th>
            <SortButton sort={sort} col="name" onSort={() => onSort("name", false)}>
              {heading}
            </SortButton>
          </th>
          {measures.map((m) => (
            <th
              key={m.key}
              className="pair"
              colSpan={2}
              title={`${m.title}: each group's amount, then its share of the whole`}
            >
              <SortButton sort={sort} col={m.key} onSort={() => onSort(m.key)}>
                {m.title}
              </SortButton>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {groups.map((g) => (
          <tr key={g.key}>
            <td>
              <span className={`swatch ${slotClass(slots.get(g.key) ?? OTHER)}`} />
              {g.label}
            </td>
            {measures.flatMap((m, i) => {
              const v = sumOf(g.rows, m.value);
              const show = v >= 0.05;
              return [
                <td key={m.key} className="n pv">
                  {show ? m.format(v) : null}
                </td>,
                <td key={`${m.key}%`} className="ps muted small">
                  {show ? pct(v / (totals[i] || 1)) : null}
                </td>,
              ];
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
