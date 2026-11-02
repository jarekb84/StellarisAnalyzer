// The planet list: columns as data, rows grouped (sector, designation, plan) and sortable.
// A trend column is two cells under one header: the value, then its change and sparkline
// stacked small beside it, so the value stays the thing the eye lands on.
import { createContext, type ReactNode, useContext, useState } from "react";
import { GameIcon } from "@/app/icons";
import type { PlanetRow } from "./actions";
import { metricsOf, type TrendDef } from "./data";
import { series } from "./history";
import { roleLabel } from "./roles";
import { Delta, Sparkline } from "./Sparkline";
import type { Level } from "./signals";
import type { PlanetSnapshot } from "./types";

export interface Column {
  key: string;
  label: string;
  /** Header icon id; with `iconOnly` the label is the icon's tooltip. */
  icon?: string;
  iconOnly?: boolean;
  title?: string;
  className?: string;
  render: (row: PlanetRow) => ReactNode;
  /** Sort key; columns without one aren't sortable. */
  sort?: (row: PlanetRow) => number | string;
  /** Adds a cell with the value's change and sparkline. */
  trend?: TrendDef;
  /** Highlight for the value cell. */
  level?: (row: PlanetRow) => Level | null;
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

/** A trend value's change since the comparison (top) and its sparkline (below), both small. */
export function TrendMini({ row, def }: { row: PlanetRow; def: TrendDef }) {
  const { snaps, compare, strategic } = useContext(TrendContext);
  const now = def.get(row.p, row.m);
  const before = compare?.planets.find((x) => x.planetId === row.p.planetId);
  const then = before ? def.get(before, metricsOf(before, strategic)) : undefined;
  const points = series(snaps, row.p.planetId, (p) => def.get(p, metricsOf(p, strategic)));
  if (!now && points.every((x) => !x.value)) return null;
  return (
    <span className="tmini">
      <Delta now={now} then={then} better={def.better} format={def.format} />
      <Sparkline points={points} format={def.format} width={44} height={12} />
    </span>
  );
}

/** A value column with a trend: shows the value (blank for zero when `blankZero`). */
export function trendValue(def: TrendDef, blankZero = false) {
  return (r: PlanetRow) => {
    const v = def.get(r.p, r.m);
    return v === null || (blankZero && Math.round(v) === 0) ? null : def.format(v);
  };
}

export type GroupMode = "sector" | "designation" | "plan" | "none";

export const GROUP_MODES: [GroupMode, string][] = [
  ["none", "None"],
  ["sector", "Sector"],
  ["designation", "Designation"],
  ["plan", "Plan"],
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
            r.p.sectorId ? `governor ${r.p.sectorGovernor ?? "none"}` : "",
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
  const parts = [`${group.rows.length}`, `${sum((r) => r.p.pops).toLocaleString()} pops`];
  if (group.sub) parts.push(group.sub);
  return (
    <tr className="group-row">
      <td colSpan={span}>
        <b>{group.label}</b> <span className="muted small">{parts.join(" · ")}</span>
      </td>
    </tr>
  );
}

function Head({ c }: { c: Column }) {
  if (!c.icon) return <>{c.label}</>;
  return (
    <span className="th-icon">
      <GameIcon id={c.icon} title={c.label} fallback={c.iconOnly ? c.label : null} />
      {!c.iconOnly && c.label}
    </span>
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
  const span = columns.reduce((n, c) => n + (c.trend ? 2 : 1), 0);

  return (
    <div className="table-wrap">
      <table className="planets">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={c.className}
                colSpan={c.trend ? 2 : undefined}
                title={c.title ?? (c.iconOnly ? c.label : undefined)}
              >
                {c.sort ? (
                  <button type="button" className="th-sort" onClick={() => onHead(c)}>
                    <Head c={c} />
                    {sort?.key === c.key ? (sort.desc ? " ▾" : " ▴") : ""}
                  </button>
                ) : (
                  <Head c={c} />
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groupRows(rows, groupMode).map((g) => [
            groupMode === "none" ? null : <GroupHead key={`g:${g.key}`} group={g} span={span} />,
            ...sorted(g.rows).map((r) => (
              <tr key={r.p.planetId}>
                {columns.flatMap((c) => {
                  const level = c.level?.(r);
                  const cls = [c.className, level && `lv lv-${level}`].filter(Boolean).join(" ");
                  const cell = (
                    <td key={c.key} className={cls || undefined}>
                      {c.render(r)}
                    </td>
                  );
                  return c.trend
                    ? [
                        cell,
                        <td key={`${c.key}:t`} className="t">
                          <TrendMini row={r} def={c.trend} />
                        </td>,
                      ]
                    : [cell];
                })}
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}
