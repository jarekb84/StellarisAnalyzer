// Expandable tree rows for any table: which rows are open, "Expand all", and the first cell's
// caret and indent. A share bar for cells that show part of a whole.
import { type ReactNode, useState } from "react";
import "./tree.css";

export interface Expansion {
  open: ReadonlySet<string>;
  toggle: (key: string) => void;
  setAll: (keys: string[]) => void;
}

export function useExpansion(): Expansion {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  return {
    open,
    toggle: (key) =>
      setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }),
    setAll: (keys) => setOpen(new Set(keys)),
  };
}

interface TreeNode {
  key: string;
  children: readonly TreeNode[];
}

/** Every key in a tree, for "expand all". */
function allKeys(nodes: readonly TreeNode[]): string[] {
  return nodes.flatMap((n) => [n.key, ...allKeys(n.children)]);
}

/** Expand every level, or fold back to the top. */
export function ExpandAll({ nodes, x }: { nodes: readonly TreeNode[]; x: Expansion }) {
  if (!nodes.some((n) => n.children.length)) return null;
  // Only this tree's rows count: switching side or grouping leaves the old tree's keys behind.
  const keys = allKeys(nodes);
  const any = keys.some((k) => x.open.has(k));
  return (
    <button
      type="button"
      className="link small expand-all"
      onClick={() => x.setAll(any ? [] : keys)}
    >
      {any ? "Collapse all" : "Expand all"}
    </button>
  );
}

/** The caret and indent of a tree row's first cell. */
export function TreeCell({
  depth,
  open,
  hasChildren,
  onToggle,
  children,
}: {
  depth: number;
  open: boolean;
  hasChildren: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <span className="tree-cell" style={{ paddingLeft: depth * 18 }}>
      {hasChildren ? (
        <button
          type="button"
          className="caret"
          aria-expanded={open}
          aria-label={open ? "Collapse" : "Expand"}
          onClick={onToggle}
        >
          {open ? "▾" : "▸"}
        </button>
      ) : (
        <span className="caret" />
      )}
      {children}
    </span>
  );
}

/**
 * A thin bar along the bottom of a number cell, as long as `value` (0–1) of the cell. It grows
 * from the right, under the right-aligned number. The cell needs the `bar-cell` class.
 */
export function CellBar({ value }: { value: number }) {
  if (!(value > 0.0005)) return null;
  return <div className="cellbar" style={{ width: `${Math.min(value * 100, 100).toFixed(1)}%` }} />;
}
