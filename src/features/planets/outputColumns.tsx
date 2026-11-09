// The Output tab: what each planet makes a month, one sortable column per resource, beside
// who governs it. Sorting by a resource finds the planets a governor's bonus would help most.
import { orderResources } from "@/domain/resources";
import type { PlanetRow } from "./actions";
import type { Column } from "./PlanetTable";

const amount = (n: number) => (Math.abs(n) >= 100 ? Math.round(n).toLocaleString() : n.toFixed(1));

/** The planet's governor; without one, the sector governor's name, dimmed. */
export function GovernorCell({ row }: { row: PlanetRow }) {
  const { p } = row;
  if (p.governor)
    return (
      <span
        className="nowrap"
        title={p.sectorCapital ? `Sector governor of ${p.sector}` : "Planet governor"}
      >
        {p.governor}
        {p.sectorCapital && <span className="flag"> ★</span>}
      </span>
    );
  if (!p.sectorGovernor) return null;
  return (
    <span
      className="nowrap dimmed"
      title="No planet governor: the sector governor's sector bonuses apply here"
    >
      {p.sectorGovernor}
    </span>
  );
}

/** Resources any planet makes, in the app's order (strategic ones after the basics). */
export function producedResources(rows: PlanetRow[], strategic: readonly string[]): string[] {
  const keys = new Set<string>();
  for (const r of rows)
    for (const [k, v] of Object.entries(r.p.produces)) if (Math.abs(v) >= 0.05) keys.add(k);
  return orderResources(keys, strategic);
}

export function outputColumns(
  rows: PlanetRow[],
  names: Record<string, string>,
  strategic: readonly string[],
): Column[] {
  const governor: Column = {
    key: "governor",
    label: "Governor",
    title:
      "Planet governor (★: also the sector governor). Dimmed: no planet governor, so the sector governor's.",
    render: (r) => <GovernorCell row={r} />,
    sort: (r) => r.p.governor ?? "",
  };
  const resources = producedResources(rows, strategic).map(
    (key): Column => ({
      key: `out:${key}`,
      label: names[key] ?? key,
      icon: `res:${key}`,
      iconOnly: true,
      title: `${names[key] ?? key} made a month (gross). Hover a value for the net after upkeep.`,
      className: "n",
      render: (r) => {
        const v = r.p.produces[key] ?? 0;
        if (Math.abs(v) < 0.05) return null;
        const net = r.p.net[key];
        return (
          <span title={net === undefined ? undefined : `Net ${amount(net)}`}>{amount(v)}</span>
        );
      },
      sort: (r) => r.p.produces[key] ?? 0,
    }),
  );
  return [governor, ...resources];
}
