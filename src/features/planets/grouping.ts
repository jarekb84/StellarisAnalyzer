// Planet groups: by sector, designation or plan. The list's group rows, the sidebar tree and
// the Allocation tab's charts all cut the colonies the same way.
import { compareValues } from "@/app/sort";
import type { PlanetRow } from "./actions";
import { roleLabel } from "./roles";

export type GroupMode = "sector" | "designation" | "plan" | "none";

export const GROUP_MODES: [GroupMode, string][] = [
  ["none", "None"],
  ["sector", "Sector"],
  ["designation", "Designation"],
  ["plan", "Plan"],
];

/** How groups are ordered: by name, or most planets or pops first. */
export type GroupOrder = "name" | "planets" | "pops";

export const GROUP_ORDERS: [GroupOrder, string][] = [
  ["name", "A–Z"],
  ["planets", "Planets"],
  ["pops", "Pops"],
];

export interface PlanetGroup {
  key: string;
  label: string;
  /** More about the group (a sector's governor), or "". */
  sub: string;
  rows: PlanetRow[];
}

export const sumOf = (rows: readonly PlanetRow[], f: (r: PlanetRow) => number) =>
  rows.reduce((n, r) => n + f(r), 0);

function groupOf(r: PlanetRow, mode: Exclude<GroupMode, "none">): [string, string, string] {
  if (mode === "sector")
    return [
      r.p.sectorId ?? "",
      r.p.sector ?? "Outside any sector",
      r.p.sectorId ? `governor ${r.p.sectorGovernor ?? "none"}` : "",
    ];
  if (mode === "designation") return [r.p.designation, r.p.designationName, ""];
  return [r.plan?.role ?? "", r.plan?.role ? roleLabel(r.plan.role) : "No plan yet", ""];
}

const byName = (a: PlanetRow, b: PlanetRow) => compareValues(a.p.name, b.p.name);

/**
 * Planets in groups, each group's planets A–Z (worlds and habitats together). Groups go A–Z
 * by default, or most planets or pops first; the catch-all (outside any sector, no plan yet)
 * goes last. "none" is one group of every planet.
 */
export function groupRows(
  rows: readonly PlanetRow[],
  mode: GroupMode,
  order: GroupOrder = "name",
): PlanetGroup[] {
  if (mode === "none")
    return [{ key: "all", label: "All planets", sub: "", rows: [...rows].sort(byName) }];
  const groups = new Map<string, PlanetGroup>();
  for (const r of rows) {
    const [key, label, sub] = groupOf(r, mode);
    let g = groups.get(key);
    if (!g) {
      g = { key, label, sub, rows: [] };
      groups.set(key, g);
    }
    g.rows.push(r);
  }
  const size = (g: PlanetGroup) =>
    order === "pops" ? sumOf(g.rows, (r) => r.p.pops) : order === "planets" ? g.rows.length : 0;
  const list = [...groups.values()];
  for (const g of list) g.rows.sort(byName);
  return list.sort(
    (a, b) =>
      Number(a.key === "") - Number(b.key === "") ||
      size(b) - size(a) ||
      compareValues(a.label, b.label),
  );
}
