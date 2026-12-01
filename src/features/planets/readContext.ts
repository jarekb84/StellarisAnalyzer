// What the planet readers share: the open save, game text and data, and small helpers.
import { type Loc, localise } from "@/gamedata/loc";
import type { PlanetGameData } from "@/gamedata/planets";
import type { Gamestate, Table } from "@/parse/gamestate";
import type { PdxNode } from "@/parse/pdx";
import type { CountRow } from "./types";

export interface Context {
  gs: Gamestate;
  loc: Loc;
  data: PlanetGameData;
  planets: Table;
  leaders: Table;
  species: Table;
  sectorBySystem: Map<string, { id: string; name: string; capital: string }>;
}

/** The ids in a list node. */
export const ids = (node: PdxNode | undefined) =>
  (node?.values() ?? []).filter((v): v is string => typeof v === "string");

/** Rounded to `digits` decimals. */
export const round = (n: number, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits;

/** How many of each type, most first. */
export function counts(types: string[], loc: Loc): CountRow[] {
  const by = new Map<string, number>();
  for (const t of types) by.set(t, (by.get(t) ?? 0) + 1);
  return [...by]
    .map(([type, count]) => ({ type, name: localise(loc, type), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
