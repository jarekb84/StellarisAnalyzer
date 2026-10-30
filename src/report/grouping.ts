import type { BattleRecord } from "@/domain/types";

export type GroupMode = "species" | "empire" | "war" | "system" | "date";

export const GROUP_MODES: [GroupMode, string][] = [
  ["species", "Species"],
  ["empire", "Empire"],
  ["war", "War"],
  ["system", "System"],
  ["date", "Date"],
];

export interface BattleGroup {
  key: string;
  label: string;
  /** Secondary line: the empires behind a species, the species behind an empire, … */
  sub: string;
  battles: BattleRecord[];
}

const NO_WAR = "No declared war";

function keysFor(b: BattleRecord, mode: GroupMode): string[] {
  switch (mode) {
    case "species":
      return [...new Set(b.enemies.map((e) => e.species ?? e.countryName))];
    case "empire":
      return [...new Set(b.enemies.map((e) => e.countryName))];
    case "war":
      return [...new Set(b.enemies.map((e) => e.war ?? NO_WAR))];
    case "system":
      return [b.system];
    case "date":
      return ["All battles"];
  }
}

function subFor(battles: BattleRecord[], mode: GroupMode, key: string): string {
  const names = new Set<string>();
  for (const b of battles) {
    for (const e of b.enemies) {
      if (mode === "species" && (e.species ?? e.countryName) === key) names.add(e.countryName);
      else if (mode === "empire" && e.countryName === key && e.species) names.add(e.species);
      else if (mode === "war" && (e.war ?? NO_WAR) === key) names.add(e.countryName);
      else if (mode === "system") names.add(e.countryName);
    }
  }
  return [...names].join(", ");
}

export const byNewest = (a: BattleRecord, b: BattleRecord) =>
  b.endDate.localeCompare(a.endDate) || b.startDate.localeCompare(a.startDate);

/** A battle against two empires appears under both. Newest group and battle first. */
export function groupBattles(battles: BattleRecord[], mode: GroupMode): BattleGroup[] {
  const groups = new Map<string, BattleRecord[]>();
  for (const b of battles) {
    for (const k of keysFor(b, mode)) {
      const list = groups.get(k) ?? [];
      list.push(b);
      groups.set(k, list);
    }
  }
  return [...groups]
    .map(([key, list]) => {
      list.sort(byNewest);
      return { key, label: key, sub: subFor(list, mode, key), battles: list };
    })
    .sort((a, b) => byNewest(a.battles[0] as BattleRecord, b.battles[0] as BattleRecord));
}
