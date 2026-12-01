import type { DebriefDb } from "@/db/schema";
import type { PlanetExtract } from "./extract";
import type { PlanetPlan } from "./types";

/** Store one save's colonies as a snapshot. Runs inside the importer's transaction. */
export async function storePlanets(
  database: DebriefDb,
  extract: PlanetExtract,
  playthroughId: string,
  save: { fileName: string; gameDate: string },
): Promise<number> {
  if (!save.gameDate || !extract.planets.length) return 0;
  await database.planets.put({
    id: `${playthroughId}|${save.gameDate}`,
    playthroughId,
    gameDate: save.gameDate,
    saveName: save.fileName,
    planets: extract.planets,
    resourceNames: extract.resourceNames,
    strategic: extract.strategic,
    budget: extract.budget,
    species: extract.species,
  });
  return extract.planets.length;
}

const planId = (playthroughId: string, planetId: string) => `${playthroughId}|${planetId}`;

export async function savePlan(
  playthroughId: string,
  planetId: string,
  change: Partial<Pick<PlanetPlan, "role" | "notes">>,
  database: DebriefDb,
): Promise<void> {
  const id = planId(playthroughId, planetId);
  const existing = await database.plans.get(id);
  await database.plans.put({
    id,
    playthroughId,
    planetId,
    role: existing?.role ?? "",
    notes: existing?.notes ?? "",
    ...change,
    updatedAt: Date.now(),
  });
}
