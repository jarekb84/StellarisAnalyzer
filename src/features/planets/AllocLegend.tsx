// The Allocation tab's legend: each group's colour, and its count and share of every measure
// the donuts chart.
import type { PlanetRow } from "./actions";
import { OTHER } from "./allocation";
import { pct } from "./allocFormat";
import { slotClass } from "./Donut";
import { type PlanetGroup, sumOf } from "./grouping";

/** A donut's measure: title, value per planet, unit under the total, and its format. */
export type Measure = [string, (r: PlanetRow) => number, string, (n: number) => string];

export function AllocLegend({
  groups,
  slots,
  measures,
  totals,
  heading,
}: {
  groups: PlanetGroup[];
  slots: ReadonlyMap<string, number>;
  measures: Measure[];
  totals: number[];
  heading: string;
}) {
  return (
    <table className="mini alloc-legend">
      <thead>
        <tr>
          <th>{heading}</th>
          {measures.map(([title]) => (
            <th key={title} className="n" colSpan={2}>
              {title}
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
            {measures.flatMap(([title, f, , format], i) => {
              const v = sumOf(g.rows, f);
              const share = v / (totals[i] || 1);
              return [
                <td key={title} className="n">
                  {v >= 0.05 ? format(v) : null}
                </td>,
                <td key={`${title}%`} className="n muted small">
                  {v >= 0.05 ? pct(share) : null}
                </td>,
              ];
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
