// The planet list: columns as data, rows grouped (sector, designation, plan) and sortable,
// with a totals row per group and one for all planets.
// A trend column is two cells under one header: the value, then its change and sparkline
// stacked small beside it, so the value stays the thing the eye lands on.
import { createContext, type ReactNode, useContext, useState } from "react";
import { GameIcon } from "@/app/icons";
import { useStoredSet } from "@/app/prefs";
import type { PlanetRow } from "./actions";
import { metricsOf, type TrendDef } from "./data";
import { type GroupMode, groupRows, sumOf } from "./grouping";
import { series } from "./history";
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
  /** The cell for a set of planets (a group, or all of them); without one it stays blank. */
  total?: (rows: PlanetRow[]) => ReactNode;
  /** A value that adds up across planets: sorting by the column orders groups by its sum. */
  sum?: (row: PlanetRow) => number;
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
function TrendMini({ row, def }: { row: PlanetRow; def: TrendDef }) {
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

/** A column whose group and total cells add up its rows. Zero shows blank. */
export function summed(
  f: (r: PlanetRow) => number,
  format: (n: number) => ReactNode = (n) => (Math.round(n) ? Math.round(n).toLocaleString() : null),
): Pick<Column, "sum" | "total"> {
  return { sum: f, total: (rows) => format(sumOf(rows, f)) };
}

/** A row for a set of planets (a group, or all of them): its name, then each column's total. */
function SetRow({
  label,
  rows,
  columns,
  sub,
  fold,
  head,
}: {
  label: string;
  rows: PlanetRow[];
  columns: Column[];
  sub?: string;
  fold?: { open: boolean; toggle: () => void };
  /** The All planets row sits in the header, so it stays in view. */
  head?: boolean;
}) {
  const Cell = head ? "th" : "td";
  const pops = Math.round(sumOf(rows, (r) => r.p.pops)).toLocaleString();
  const parts = [`${rows.length} planet${rows.length === 1 ? "" : "s"}`, `${pops} pops`];
  if (sub) parts.push(sub);
  return (
    <tr className={head ? "totals" : "group-row"}>
      {columns.map((c, i) =>
        i === 0 ? (
          <Cell key={c.key} className={c.className}>
            <div className="pcell gcell">
              {fold && (
                <button
                  type="button"
                  className="caret"
                  aria-expanded={fold.open}
                  aria-label={fold.open ? "Collapse" : "Expand"}
                  onClick={fold.toggle}
                >
                  {fold.open ? "▾" : "▸"}
                </button>
              )}
              <span className="glabel">
                <b>{label}</b>
                <span className="psub">{parts.join(" · ")}</span>
              </span>
            </div>
          </Cell>
        ) : (
          <Cell key={c.key} className={c.className} colSpan={c.trend ? 2 : undefined}>
            {c.total?.(rows)}
          </Cell>
        ),
      )}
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

function PlanetRowCells({ r, columns }: { r: PlanetRow; columns: Column[] }) {
  return (
    <tr>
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
  );
}

type Sort = { key: string; desc: boolean } | null;

function compare(x: number | string, y: number | string, desc: boolean) {
  const c =
    typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
  return desc ? -c : c;
}

/**
 * The planet list. Above the planets, an All planets row totals every column that adds up;
 * grouped, each group gets the same row and folds away, so folding every group leaves a
 * summary table. Sorting by a column that adds up orders the groups by their totals too.
 */
export function PlanetTable({
  rows,
  columns,
  groupMode,
}: {
  rows: PlanetRow[];
  columns: Column[];
  groupMode: GroupMode;
}) {
  const [sort, setSort] = useState<Sort>(null);
  const [folded, setFolded] = useStoredSet("planetFolded");
  const sortCol = columns.find((c) => c.key === sort?.key);
  const sorted = (list: PlanetRow[]) => {
    const f = sortCol?.sort;
    if (!f || !sort) return list;
    return [...list].sort((a, b) => compare(f(a), f(b), sort.desc));
  };
  const groups = groupRows(rows, groupMode);
  const sum = sortCol?.sum;
  if (sum && sort)
    groups.sort((a, b) => compare(sumOf(a.rows, sum), sumOf(b.rows, sum), sort.desc));
  const grouped = groupMode !== "none";
  const foldKey = (key: string) => `${groupMode}:${key}`;
  const toggle = (key: string) => {
    const next = new Set(folded);
    if (!next.delete(foldKey(key))) next.add(foldKey(key));
    setFolded(next);
  };
  const anyOpen = groups.some((g) => !folded.has(foldKey(g.key)));
  const foldAll = () => {
    const others = [...folded].filter((k) => !k.startsWith(`${groupMode}:`));
    setFolded(anyOpen ? [...others, ...groups.map((g) => foldKey(g.key))] : others);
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
            {columns.map((c, i) => (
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
                {i === 0 && grouped && (
                  <button type="button" className="link small fold-all" onClick={foldAll}>
                    {anyOpen ? "Collapse all" : "Expand all"}
                  </button>
                )}
              </th>
            ))}
          </tr>
          <SetRow label="All planets" rows={rows} columns={columns} head />
        </thead>
        <tbody>
          {grouped
            ? groups.map((g) => {
                const open = !folded.has(foldKey(g.key));
                return [
                  <SetRow
                    key={`g:${g.key}`}
                    label={g.label}
                    sub={g.sub}
                    rows={g.rows}
                    columns={columns}
                    fold={{ open, toggle: () => toggle(g.key) }}
                  />,
                  ...(open
                    ? sorted(g.rows).map((r) => (
                        <PlanetRowCells key={r.p.planetId} r={r} columns={columns} />
                      ))
                    : []),
                ];
              })
            : sorted(rows).map((r) => (
                <PlanetRowCells key={r.p.planetId} r={r} columns={columns} />
              ))}
        </tbody>
      </table>
    </div>
  );
}
