// The planet list: columns as data, rows grouped (sector, designation, plan) and sortable,
// and value cells that carry a sparkline and a delta against the comparison snapshot.
import { createContext, type ReactNode, useContext, useState } from "react";
import type { PlanetRow } from "./actions";
import { metricsOf, type TrendDef } from "./data";
import { series } from "./history";
import { roleLabel } from "./roles";
import { Delta, Sparkline } from "./Sparkline";
import type { PlanetSnapshot } from "./types";

export interface Column {
  key: string;
  label: string;
  title?: string;
  className?: string;
  render: (row: PlanetRow) => ReactNode;
  /** Sort key; columns without one aren't sortable. */
  sort?: (row: PlanetRow) => number | string;
}

export interface TrendContextValue {
  snaps: PlanetSnapshot[];
  compare: PlanetSnapshot | null;
  strategic: ReadonlySet<string>;
}

export const TrendContext = createContext<TrendContextValue>({
  snaps: [],
  compare: null,
  strategic: new Set(),
});

/** A value with its sparkline over every import and its change since the comparison. */
export function TrendCell({ row, def }: { row: PlanetRow; def: TrendDef }) {
  const { snaps, compare, strategic } = useContext(TrendContext);
  const now = def.get(row.p, row.m);
  const before = compare?.planets.find((x) => x.planetId === row.p.planetId);
  const then = before ? def.get(before, metricsOf(before, strategic)) : undefined;
  const points = series(snaps, row.p.planetId, (p) => def.get(p, metricsOf(p, strategic)));
  return (
    <span className="trend">
      <span className="num">{now === null ? "—" : def.format(now)}</span>
      <Sparkline points={points} format={def.format} />
      <Delta now={now} then={then} better={def.better} format={def.format} />
    </span>
  );
}

export type GroupMode = "sector" | "designation" | "plan" | "none";

export const GROUP_MODES: [GroupMode, string][] = [
  ["sector", "Sector"],
  ["designation", "Designation"],
  ["plan", "Plan"],
  ["none", "None"],
];

interface Group {
  key: string;
  label: string;
  sub: string;
  rows: PlanetRow[];
}

export function groupRows(rows: PlanetRow[], mode: GroupMode): Group[] {
  if (mode === "none") return [{ key: "all", label: "", sub: "", rows }];
  const groups = new Map<string, Group>();
  for (const r of rows) {
    const [key, label, sub] =
      mode === "sector"
        ? [
            r.p.sectorId ?? "",
            r.p.sector ?? "Outside any sector",
            r.p.sectorId ? `Governor: ${r.p.sectorGovernor ?? "none"}` : "",
          ]
        : mode === "designation"
          ? [r.p.designation, r.p.designationName, ""]
          : [r.plan?.role ?? "", r.plan?.role ? roleLabel(r.plan.role) : "No plan yet", ""];
    let g = groups.get(key);
    if (!g) {
      g = { key, label, sub, rows: [] };
      groups.set(key, g);
    }
    g.rows.push(r);
  }
  const pops = (g: Group) => g.rows.reduce((n, r) => n + r.p.pops, 0);
  return [...groups.values()].sort((a, b) => pops(b) - pops(a));
}

function GroupHead({ group, span }: { group: Group; span: number }) {
  const sum = (f: (r: PlanetRow) => number) => group.rows.reduce((n, r) => n + f(r), 0);
  const parts = [
    `${group.rows.length} planet(s)`,
    `${sum((r) => r.p.pops).toLocaleString()} pops`,
    `${sum((r) => r.m.openJobs).toLocaleString()} open jobs`,
  ];
  const idle = sum((r) => r.m.idle);
  if (idle) parts.push(`${idle.toLocaleString()} idle`);
  return (
    <tr className="group-row">
      <td colSpan={span}>
        <b>{group.label}</b> <span className="muted small">{parts.join(" · ")}</span>
        {group.sub && <span className="muted small"> · {group.sub}</span>}
      </td>
    </tr>
  );
}

export function PlanetTable({
  rows,
  columns,
  groupMode,
}: {
  rows: PlanetRow[];
  columns: Column[];
  groupMode: GroupMode;
}) {
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(null);
  const sortCol = columns.find((c) => c.key === sort?.key);
  const sorted = (list: PlanetRow[]) => {
    if (!sortCol?.sort || !sort) return list;
    const f = sortCol.sort;
    return [...list].sort((a, b) => {
      const x = f(a);
      const y = f(b);
      const c =
        typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return sort.desc ? -c : c;
    });
  };
  const onHead = (c: Column) => {
    if (!c.sort) return;
    setSort(sort?.key === c.key ? { key: c.key, desc: !sort.desc } : { key: c.key, desc: true });
  };

  return (
    <div className="table-wrap">
      <table className="planets">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={c.className} title={c.title}>
                {c.sort ? (
                  <button type="button" className="th-sort" onClick={() => onHead(c)}>
                    {c.label}
                    {sort?.key === c.key ? (sort.desc ? " ▾" : " ▴") : ""}
                  </button>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groupRows(rows, groupMode).map((g) => [
            groupMode === "none" ? null : (
              <GroupHead key={`g:${g.key}`} group={g} span={columns.length} />
            ),
            ...sorted(g.rows).map((r) => (
              <tr key={r.p.planetId}>
                {columns.map((c) => (
                  <td key={c.key} className={c.className}>
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}
