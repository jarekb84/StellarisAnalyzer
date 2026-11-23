// The Population tab: pops, room to grow, open jobs by stratum, idle pops, pops by kind and
// the main species. Group rows add each column up.
import type { PlanetRow } from "./actions";
import { int } from "./cells";
import type { SharedColumns } from "./columns";
import { sumOf } from "./grouping";
import { type Column, summed } from "./PlanetTable";

const STRATA: [string, string][] = [
  ["ruler", "Ruler"],
  ["specialist", "Specialist"],
  ["worker", "Worker"],
];

const blank = (n: number) => (Math.round(n) ? int(n) : null);

/** The species with the most pops across some planets, its share, and how many others. */
function MainSpecies({ rows }: { rows: PlanetRow[] }) {
  const by = new Map<string, number>();
  for (const r of rows)
    for (const g of r.p.groups) by.set(g.species, (by.get(g.species) ?? 0) + g.pops);
  const list = [...by].sort((a, b) => b[1] - a[1]);
  const pops = sumOf(rows, (r) => r.p.pops);
  const [top] = list;
  if (!top || !pops) return null;
  const tip = list.map(([s, n]) => `${s} ${int(n)}`).join("\n");
  return (
    <span title={tip}>
      {top[0]} <span className="muted">{Math.round((top[1] / pops) * 100)}%</span>
      {list.length > 1 && <span className="muted small"> +{list.length - 1}</span>}
    </span>
  );
}

export function populationColumns(s: SharedColumns): Column[] {
  return [
    s.planet,
    s.pops,
    s.maxPops,
    s.fill,
    s.growth,
    ...STRATA.map(
      ([stratum, label]): Column => ({
        key: `open:${stratum}`,
        label: `Open ${label.toLowerCase()}`,
        className: "n",
        render: (r) => blank(r.m.openByStratum[stratum] ?? 0),
        sort: (r) => r.m.openByStratum[stratum] ?? 0,
        ...summed((r) => r.m.openByStratum[stratum] ?? 0),
      }),
    ),
    s.idle,
    {
      key: "idleRobots",
      label: "Idle robots",
      className: "n",
      render: (r) => blank(r.m.idleRobots),
      sort: (r) => r.m.idleRobots,
      ...summed((r) => r.m.idleRobots),
    },
    ...(["organic", "robot", "machine"] as const).map(
      (k): Column => ({
        key: `kind:${k}`,
        label: k[0]?.toUpperCase() + k.slice(1),
        className: "n",
        render: (r) => blank(r.m.byKind[k] ?? 0),
        sort: (r) => r.m.byKind[k] ?? 0,
        ...summed((r) => r.m.byKind[k] ?? 0),
      }),
    ),
    {
      key: "species",
      label: "Main species",
      className: "nowrap",
      render: (r) => <MainSpecies rows={[r]} />,
      total: (rows) => <MainSpecies rows={rows} />,
    },
  ];
}
