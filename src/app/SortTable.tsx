// A dense sortable table in the planet list's style (sticky header and first column, icon
// headers, colour past a threshold), for any row type. Click a header to sort; again to flip.
import type { ReactNode } from "react";
import type { Level } from "@/features/planets/signals";
import { GameIcon } from "./icons";
import { SortButton, type SortValue, sortRows, useSort } from "./sort";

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
  sort?: (row: T) => SortValue;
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
  const [sort, toggle] = useSort(initialSort ? { key: initialSort, desc: true } : null);
  const sorted = sortRows(rows, columns.find((c) => c.key === sort?.key)?.sort, sort);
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
                  <SortButton sort={sort} col={c.key} onSort={() => toggle(c.key)}>
                    <Head c={c} />
                  </SortButton>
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
