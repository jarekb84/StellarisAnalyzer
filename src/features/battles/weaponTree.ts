/**
 * The Damage section's trees. Our weapon opens onto two lists: the enemy classes it hit (recorded
 * per enemy fleet, split by hits per class) and our designs fitted with it (from our loadouts,
 * whether or not they fought; damage per design is a split). Their weapon opens onto the designs
 * of ours it hit. Their loadouts are never read: only what they fired, per fleet.
 */
import { Damage, Shots } from "./analysis";
import {
  type BreakdownNode,
  breakdown,
  groupKeys,
  type Side,
  sumParts,
  type ViewNames,
} from "./breakdown";
import { carriersOf } from "./designs";
import type { Part, Parts } from "./parts";
import type { DesignLoadout } from "./types";

/** A row that names a list below it rather than a fleet, design or weapon. */
export type GroupId = "on-them" | "carried-by";

function withSide(nodes: BreakdownNode[], side: Side): BreakdownNode[] {
  return nodes.map((n) => ({ ...n, side, children: withSide(n.children, side) }));
}

function groupNode(key: string, id: GroupId, children: BreakdownNode[]): BreakdownNode {
  return {
    key,
    level: "group",
    id,
    damage: new Damage(),
    shots: new Shots(),
    dmgExact: true,
    shotsExact: true,
    fleets: new Set(),
    designs: new Set(),
    children,
  };
}

/** Our designs fitted with a weapon, each with its share of the weapon's fire. */
function carrierNodes(
  weapon: BreakdownNode,
  fired: Part[],
  view: ViewNames,
  loadouts: DesignLoadout[],
): BreakdownNode[] {
  const prefix = `${weapon.key}/carried-by`;
  const nameOf = (design: string) => view.designs[design]?.name;
  const carriers = carriersOf(weapon.id, loadouts, view);
  const listed = new Set(carriers.map((c) => c.name));
  const nodes = carriers.map((carry): BreakdownNode => {
    const list = fired.filter((p) => p.design && nameOf(p.design) === carry.name);
    return {
      key: `${prefix}/${carry.name}`,
      level: "design",
      id: list[0]?.design ?? "",
      side: "ours",
      carry,
      ...sumParts(list),
      fleets: new Set(list.map((p) => p.fleet)),
      designs: new Set(list.map((p) => p.design)),
      children: [],
    };
  });
  // Fire no listed design accounts for: ships lost in the battle, allies, unread designs.
  const rest = fired.filter((p) => !listed.has(nameOf(p.design) ?? ""));
  return [
    ...nodes,
    ...withSide(breakdown(rest, ["design"], groupKeys(view, "ours"), prefix), "ours"),
  ];
}

export function ourWeaponTree(
  view: ViewNames,
  parts: Parts,
  loadouts: DesignLoadout[],
): BreakdownNode[] {
  const theirKeys = groupKeys(view, "theirs");
  return breakdown(parts.ourFire, ["weapon"], groupKeys(view, "ours")).map((w) => {
    const on = parts.onThem.filter((p) => p.weapon === w.id);
    const fired = parts.ourFire.filter((p) => p.weapon === w.id);
    const groups = [
      groupNode(
        `${w.key}/on-them`,
        "on-them",
        withSide(breakdown(on, ["design"], theirKeys, `${w.key}/on-them`), "theirs"),
      ),
      groupNode(`${w.key}/carried-by`, "carried-by", carrierNodes(w, fired, view, loadouts)),
    ];
    return { ...w, children: groups.filter((g) => g.children.length) };
  });
}

/** Their weapons, each opening onto the designs of ours it hit; or their fleets, then weapons. */
export function theirWeaponTree(
  view: ViewNames,
  parts: Parts,
  by: "weapon" | "fleet",
): BreakdownNode[] {
  const theirKeys = groupKeys(view, "theirs");
  if (by === "fleet") return breakdown(parts.theirFire, ["fleet", "weapon"], theirKeys);
  const ourKeys = groupKeys(view, "ours");
  return breakdown(parts.theirFire, ["weapon"], theirKeys).map((w) => ({
    ...w,
    children: withSide(
      breakdown(
        parts.onUs.filter((p) => p.weapon === w.id),
        ["design"],
        ourKeys,
        w.key,
      ),
      "ours",
    ),
  }));
}
