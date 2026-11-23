// The Allocation tab's legend: each group's colour, and its count and share of every measure
// the donuts chart. Each measure is a value and its share side by side under one header (the
// value right-aligned, the share left-aligned against it); any header sorts the groups, and
// the donuts follow the same order.
import { SortButton, type SortState, type SortValue } from "@/app/sort";
import type { PlanetRow } from "./actions";
import { pct } from "./allocFormat";
import { colourStyle } from "./Donut";
import { type GroupColour, type GroupColours, OTHER_COLOUR } from "./groupColours";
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

/** Why a group wears its colour. */
function swatchTitle(c: GroupColour | null | undefined, names: Record<string, string>): string {
  if (!c) return "Folded into Other: past the palette's colours";
  if (!c.resource) return "Makes nothing in particular, so a colour from the palette";
  const name = c.resource === "physics_research" ? "research" : (names[c.resource] ?? c.resource);
  return `In ${name}'s colour: it makes ${pct(c.share)} of the planets' ${name}, against ${pct(c.outputShare)} of everything they make`;
}

export function AllocLegend({
  groups,
  colours,
  names,
  measures,
  totals,
  heading,
  sort,
  onSort,
  lit,
  pinned,
  hover,
  pick,
}: {
  /** Already in the legend's sort order. */
  groups: readonly PlanetGroup[];
  colours: GroupColours;
  names: Record<string, string>;
  measures: Measure[];
  totals: number[];
  heading: string;
  sort: SortState | null;
  onSort: (key: string, desc?: boolean) => void;
  /** Groups lit up with what's pointed at, the pinned one, and hover and click handlers. */
  lit: ReadonlySet<string>;
  pinned: string | null;
  hover: (key: string | null) => void;
  pick: (key: string) => void;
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
          <tr
            key={g.key}
            className={[lit.has(g.key) && "lit", pinned === g.key && "pinned"]
              .filter(Boolean)
              .join(" ")}
            onMouseEnter={() => hover(g.key)}
            onMouseLeave={() => hover(null)}
            onClick={() => pick(g.key)}
            title={
              pinned === g.key
                ? "Pinned: click again to let go"
                : "Click to pin: lights up the resources it makes most of below"
            }
          >
            <td>
              <span
                className="swatch"
                style={colourStyle(colours.get(g.key)?.colour ?? OTHER_COLOUR)}
                title={swatchTitle(colours.get(g.key), names)}
              />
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
