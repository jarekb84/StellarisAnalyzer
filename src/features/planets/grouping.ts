// Planet groups: by sector, designation or plan. The list's group rows, the sidebar tree and
// the Allocation tab's charts all cut the colonies the same way.
import type { PlanetRow } from "./actions";
import { roleLabel } from "./roles";

export type GroupMode = "sector" | "designation" | "plan" | "none";

export const GROUP_MODES: [GroupMode, string][] = [
  ["none", "None"],
  ["sector", "Sector"],
  ["designation", "Designation"],
  ["plan", "Plan"],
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

/** Planets in groups, most pops first. "none" is one group of every planet. */
export function groupRows(rows: PlanetRow[], mode: GroupMode): PlanetGroup[] {
  if (mode === "none") return [{ key: "all", label: "All planets", sub: "", rows }];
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
  const pops = (g: PlanetGroup) => sumOf(g.rows, (r) => r.p.pops);
  return [...groups.values()].sort((a, b) => pops(b) - pops(a));
}
