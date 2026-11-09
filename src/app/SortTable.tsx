// A dense sortable table in the planet list's style (sticky header and first column, icon
// headers, colour past a threshold), for any row type. Click a header to sort; again to flip.
import { type ReactNode, useState } from "react";
import type { Level } from "@/features/planets/signals";
import { GameIcon } from "./icons";

export interface SortColumn<T> {
  key: string;
  label: string;
  /** Header icon id; with `iconOnly` the label is the icon's tooltip. */
  icon?: string;
  iconOnly?: boolean;
  title?: string;
  className?: string;
  render: (row: T) => ReactNode;
  /** Sort key; columns without one aren't sortable. */
  sort?: (row: T) => number | string;
  level?: (row: T) => Level | null;
}

function Head<T>({ c }: { c: SortColumn<T> }) {
  if (!c.icon) return <>{c.label}</>;
  return (
    <span className="th-icon">
      <GameIcon id={c.icon} title={c.label} fallback={c.iconOnly ? c.label : null} />
      {!c.iconOnly && c.label}
    </span>
  );
}

export function SortTable<T>({
  rows,
  columns,
  rowKey,
  initialSort,
}: {
  rows: readonly T[];
  columns: SortColumn<T>[];
  rowKey: (row: T) => string;
  /** Column key to sort by at first, descending. */
  initialSort?: string;
}) {
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(
    initialSort ? { key: initialSort, desc: true } : null,
  );
  const f = columns.find((c) => c.key === sort?.key)?.sort;
  const sorted =
    f && sort
      ? [...rows].sort((a, b) => {
          const x = f(a);
          const y = f(b);
          const c =
            typeof x === "number" && typeof y === "number"
              ? x - y
              : String(x).localeCompare(String(y));
          return sort.desc ? -c : c;
        })
      : rows;
  const onHead = (c: SortColumn<T>) => {
    if (!c.sort) return;
    setSort(sort?.key === c.key ? { key: c.key, desc: !sort.desc } : { key: c.key, desc: true });
  };
  return (
    <div className="table-wrap">
      <table className="planets">
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                className={c.className}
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
          {sorted.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => {
                const level = c.level?.(r);
                const cls = [c.className, level && `lv lv-${level}`].filter(Boolean).join(" ");
                return (
                  <td key={c.key} className={cls || undefined}>
                    {c.render(r)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
