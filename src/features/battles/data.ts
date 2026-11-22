// What a battle report reads besides the battle: fleet power from the save before it, and our
// design loadouts (to split weapon damage across the ships carrying it).
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db } from "@/db/schema";
import type { LoadoutLookup } from "./parts";
import type { BattleRecord, DesignLoadout, PowerSnapshot } from "./types";

/** The latest imported save at or before the battle's start, if any. */
export function usePowerBefore(battle: BattleRecord): PowerSnapshot | null {
  const snaps = useLiveQuery(
    () => db.power.where("playthroughId").equals(battle.playthroughId).toArray(),
    [battle.playthroughId],
  );
  let best: PowerSnapshot | null = null;
  for (const s of snaps ?? []) {
    if (s.gameDate <= battle.startDate && (!best || s.gameDate > best.gameDate)) best = s;
  }
  return best;
}

/** Components at a ship's growth stage; the last stage when it isn't known (older imports). */
export function lookupFrom(rows: DesignLoadout[]): LoadoutLookup {
  const byId = new Map(rows.map((r) => [r.designId, r]));
  return (design, stage) => {
    const l = byId.get(design);
    if (!l) return null;
    const at = stage === undefined ? undefined : l.stages[stage];
    return (at ?? l.stages[l.stages.length - 1])?.components ?? null;
  };
}

/** Our design loadouts for a playthrough; null while loading. */
export function useLoadoutLookup(playthroughId: string | undefined): LoadoutLookup | null {
  const rows = useLiveQuery(
    () => (playthroughId ? db.loadouts.where("playthroughId").equals(playthroughId).toArray() : []),
    [playthroughId],
  );
  return useMemo(() => (rows ? lookupFrom(rows) : null), [rows]);
}
