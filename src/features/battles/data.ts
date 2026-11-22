// What a battle report reads besides the battle: fleet power from the save before it, and our
// design loadouts (to split weapon damage across the ships carrying it), and the game's
// component templates (weapon slot sizes).
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db/schema";
import type { Components } from "./slots";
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

/** Our design loadouts for a playthrough; null while loading. */
export function useLoadouts(playthroughId: string | undefined): DesignLoadout[] | null {
  return (
    useLiveQuery(
      () =>
        playthroughId ? db.loadouts.where("playthroughId").equals(playthroughId).toArray() : [],
      [playthroughId],
    ) ?? null
  );
}

/** The loaded game data's component templates; null while loading or before game data loads. */
export function useComponents(): Components | null {
  const row = useLiveQuery(() => db.gamedata.get("components"));
  return row?.id === "components" ? row.entries : null;
}
