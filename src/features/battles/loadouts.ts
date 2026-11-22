/**
 * The player's own designs and their components per growth stage, read from every save.
 * Battles only record damage per weapon; these say which of our ships carry each weapon.
 *
 *   country[player].fleets_manager.owned_fleets   our fleets (with military power: armed)
 *   fleet.ships → ships[id].ship_design_implementation.design / .growth_stage
 *   ship_design[id].growth_stages[i]              ship_size, section → component { template }
 */
import { type Loc, localise, renderName } from "@/gamedata/loc";
import type { Gamestate } from "@/parse/gamestate";
import type { PdxNode } from "@/parse/pdx";
import type { DesignLoadout } from "./types";

const strings = (node: PdxNode | undefined) =>
  (node?.values() ?? []).filter((v): v is string => typeof v === "string");

/** The design and growth stage a ship is built to. */
export function shipDesign(ship: PdxNode | null): { design: string; stage: number } | null {
  const impl = ship?.node("ship_design_implementation");
  const design = impl?.str("design");
  return design ? { design, stage: Math.trunc(impl?.num("growth_stage") ?? 0) } : null;
}

function readLoadout(node: PdxNode, loc: Loc): Omit<DesignLoadout, "id" | "playthroughId"> {
  const stages = (node.node("growth_stages")?.nodes() ?? []).map((stage) => {
    const components: Record<string, number> = {};
    for (const section of stage.all("section")) {
      if (typeof section === "string") continue;
      for (const c of section.all("component")) {
        const t = typeof c === "string" ? undefined : c.str("template");
        if (t) components[t] = (components[t] ?? 0) + 1;
      }
    }
    const size = stage.str("ship_size") ?? "";
    return { size: size && localise(loc, size), components };
  });
  return { designId: "", name: renderName(loc, node.get("name")), stages, gameDate: "" };
}

/**
 * Loadouts of the designs the player's armed fleets fly, plus `extra` design ids (the ones
 * our side flew in this save's battles).
 */
export function extractLoadouts(
  gs: Gamestate,
  opts: { playthroughId: string; loc: Loc; power: Record<string, number> },
  extra: Iterable<string> = [],
): DesignLoadout[] {
  const player = gs.playerCountry();
  if (player === null) return [];
  const fleets = gs.table("fleet");
  const ships = gs.table("ships");
  const designs = gs.table("ship_design");
  const ids = new Set(extra);
  const owned = gs.table("country").get(player)?.node("fleets_manager")?.node("owned_fleets");
  for (const entry of owned?.nodes() ?? []) {
    const fleetId = entry.str("fleet");
    if (!fleetId || !opts.power[fleetId]) continue;
    for (const shipId of strings(fleets.get(fleetId)?.node("ships"))) {
      const d = shipDesign(ships.get(shipId));
      if (d) ids.add(d.design);
    }
  }
  const gameDate = gs.meta().date;
  const out: DesignLoadout[] = [];
  for (const designId of ids) {
    const node = designs.get(designId);
    if (!node) continue;
    out.push({
      ...readLoadout(node, opts.loc),
      id: `${opts.playthroughId}|${designId}`,
      playthroughId: opts.playthroughId,
      designId,
      gameDate,
    });
  }
  return out;
}
