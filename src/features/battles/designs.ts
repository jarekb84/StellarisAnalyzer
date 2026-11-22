/**
 * Our designs' loadouts, read outside the battle record: which components a design carries (by
 * its id, or by its name when that id was replaced by an upgrade), and which of our designs carry
 * a given weapon, whether or not they fought. Only our own designs are ever stored.
 */
import type { LoadoutLookup } from "./parts";
import type { DesignInfo, DesignLoadout, FleetRecord } from "./types";

const newer = (a: DesignLoadout, b: DesignLoadout | undefined) => !b || a.gameDate > b.gameDate;

/** Newest loadout per design name. */
function byName(rows: DesignLoadout[]): Map<string, DesignLoadout> {
  const out = new Map<string, DesignLoadout>();
  for (const r of rows) if (newer(r, out.get(r.name))) out.set(r.name, r);
  return out;
}

function componentsAt(l: DesignLoadout, stage: number | undefined): Record<string, number> | null {
  const at = stage === undefined ? undefined : l.stages[stage];
  return (at ?? l.stages[l.stages.length - 1])?.components ?? null;
}

/**
 * Components at a ship's growth stage (the last stage when unknown). A design id no stored
 * loadout has falls back to the newest loadout with the same name: an upgraded design gets a new
 * id, and an old battle's ids may be gone from every save imported since.
 */
export function lookupFrom(
  rows: DesignLoadout[],
  designs: Record<string, DesignInfo> = {},
): LoadoutLookup {
  const ids = new Map(rows.map((r) => [r.designId, r]));
  const names = byName(rows);
  return (design, stage) => {
    const name = designs[design]?.name;
    const l = ids.get(design) ?? (name ? names.get(name) : undefined);
    return l ? componentsAt(l, stage) : null;
  };
}

export interface Carrier {
  /** Design name: versions of one design (upgrades) count as one. */
  name: string;
  /** How many of the weapon one ship carries, at the stage it fought at (else its last). */
  perShip: number;
  /** Ships of the design in our fleets after the battle; 0: it wasn't there. */
  ships: number;
}

interface CarrierSource {
  ours: FleetRecord[];
  designs: Record<string, DesignInfo>;
}

/** Our designs carrying a weapon: every stored loadout's newest version, plus this battle's. */
export function carriersOf(weapon: string, rows: DesignLoadout[], view: CarrierSource): Carrier[] {
  const lookup = lookupFrom(rows, view.designs);
  const out = new Map<string, Carrier>();
  // Designs that were there: as they fought.
  for (const f of view.ours) {
    for (const d of f.designsAfter) {
      const name = view.designs[d.design]?.name ?? `Design #${d.design}`;
      const perShip = lookup(d.design, d.stage)?.[weapon] ?? 0;
      if (!perShip) continue;
      const c = out.get(name);
      if (c) c.ships += d.count;
      else out.set(name, { name, perShip, ships: d.count });
    }
  }
  // Designs that weren't: as last read.
  for (const [name, l] of byName(rows)) {
    if (out.has(name)) continue;
    const perShip = componentsAt(l, undefined)?.[weapon] ?? 0;
    if (perShip) out.set(name, { name, perShip, ships: 0 });
  }
  return [...out.values()].sort((a, b) => b.ships - a.ships || a.name.localeCompare(b.name));
}
