// The Damage and Defenses sections: one side's fire (or the fire it took), grouped by weapon,
// ship or fleet, each group opening onto the levels below it.
import { useStoredState } from "@/app/prefs";
import { type CombatView, layerShares, lostIn, shipsIn } from "./analysis";
import { type BreakdownNode, breakdown, groupKeys, type Level, type Side } from "./breakdown";
import { CellOptions, type CellOpts, Segmented } from "./cells";
import { pct } from "./format";
import { defenseInsights, offenseInsights } from "./insights";
import { RowLabel } from "./labels";
import type { Parts } from "./parts";
import { TreeTable, type TreeTableProps } from "./TreeTable";
import { Insights, LayerStrip } from "./tables";

type Group = "weapon" | "ship" | "fleet";

const GROUPS: [Group, string, string][] = [
  ["weapon", "Weapon", "Each weapon, then the ships it was on (or aimed at)"],
  ["ship", "Ship", "Each design, then its weapons (or the weapons that hit it)"],
  ["fleet", "Fleet", "Each fleet, then its ships, then their weapons"],
];

const LEVELS: Record<Group, Level[]> = {
  weapon: ["weapon", "design"],
  ship: ["design", "weapon"],
  fleet: ["fleet", "design", "weapon"],
};

/** Their fire is recorded per fleet and weapon only; splitting it by class needs loadouts. */
const THEIR_FIRE_LEVELS: Record<Group, Level[] | null> = {
  weapon: ["weapon"],
  ship: null,
  fleet: ["fleet"],
};

const HEADING: Record<Group, string> = { weapon: "Weapon", ship: "Ship design", fleet: "Fleet" };

export interface SectionProps {
  view: CombatView;
  parts: Parts;
  opts: CellOpts;
  setOpts: (o: CellOpts) => void;
  /** One battle: ship counts make sense (merged battles count a fleet once per battle). */
  single: boolean;
  /** Show values split off a recorded total. */
  estimates: boolean;
}

/** Ships in a group: our fleets and designs from the fleets after the battle; their fleets. */
function shipCounter(view: CombatView, side: Side) {
  return (n: BreakdownNode): number | null => {
    const fleets = [...n.fleets].filter((i) => i >= 0);
    if (n.level === "fleet") {
      const list = side === "ours" ? view.ours : view.theirs;
      return fleets.reduce((sum, i) => sum + (list[i] ? shipsIn(list[i]) : 0), 0) || null;
    }
    if (n.level !== "design" || side !== "ours") return null;
    let sum = 0;
    for (const i of fleets)
      for (const d of view.ours[i]?.designsAfter ?? []) if (n.designs.has(d.design)) sum += d.count;
    return sum || null;
  };
}

function FireTable({
  view,
  nodes,
  side,
  heading,
  totalLabel,
  ships,
  opts,
  share,
  titles,
  estimates,
}: Omit<TreeTableProps, "label"> & { view: CombatView; side: Side }) {
  return (
    <TreeTable
      nodes={nodes}
      heading={heading}
      totalLabel={totalLabel}
      ships={ships}
      opts={opts}
      share={share}
      titles={titles}
      estimates={estimates}
      // Weapons are whoever fired them; fleets and designs belong to the side in view.
      label={(n) => <RowLabel level={n.level} id={n.id} side={side} src={view} />}
    />
  );
}

export function DamageSection({ view, parts, opts, setOpts, single, estimates }: SectionProps) {
  const [side, setSide] = useStoredState<Side>("battleDamageSide", "ours");
  const [group, setGroup] = useStoredState<Group>("battleDamageGroup", "weapon");
  const levels = side === "ours" ? LEVELS[group] : (THEIR_FIRE_LEVELS[group] ?? ["weapon"]);
  const fire = side === "ours" ? parts.ourFire : parts.theirFire;
  const nodes = breakdown(fire, levels, groupKeys(view, side));
  const shares = layerShares(side === "ours" ? view.dmgOut : view.dmgIn);
  let unmatched = 0;
  for (const p of parts.ourFire) if (p.fleet < 0) unmatched += p.damage.total;
  const unmatchedShare = unmatched / (shares.total.total || 1);
  const who = side === "ours" ? "our" : "their";

  return (
    <>
      <div className="toolbar">
        <Segmented
          label="Side"
          value={side}
          options={[
            ["ours", "Our weapons", "What we dealt, and how well it suited their defenses"],
            ["theirs", "Their weapons", "What they dealt to us"],
          ]}
          onChange={setSide}
        />
        <Segmented
          label="Group by"
          value={side === "theirs" && group === "ship" ? "weapon" : group}
          options={GROUPS}
          onChange={setGroup}
          disabled={side === "theirs" ? { ship: "Their loadouts aren't shown" } : undefined}
        />
        <CellOptions opts={opts} set={setOpts} />
      </div>
      <LayerStrip
        shares={shares.shares}
        caption={side === "ours" ? "Where our damage landed" : "Where their damage landed on us"}
      />
      <Insights items={side === "ours" ? offenseInsights(view) : defenseInsights(view)} />
      {side === "ours" && (
        <p className="note">
          The game records our damage per weapon, not per ship or fleet.{" "}
          {estimates ? (
            <>
              Ship and fleet numbers in italics are estimates: each weapon's damage and shots split
              across the surviving ships carrying it, by how many they carry, so a fleet aura,
              admiral or experience doesn't show in them.
            </>
          ) : (
            <>
              Ship and fleet rows show a number only where it's certain (a weapon only they carry);
              turn on estimates above to split the rest.
            </>
          )}
          {unmatchedShare >= 0.2 && (
            <>
              {" "}
              <b className="bad">{pct(unmatchedShare)} of our damage isn't matched to a ship</b>{" "}
              (ships lost in the battle, allies, or designs no imported save showed). Importing a
              newer save (Setup → All new) reads our current designs.
            </>
          )}
        </p>
      )}
      <FireTable
        view={view}
        side={side}
        nodes={nodes}
        heading={side === "ours" ? HEADING[group] : group === "fleet" ? "Their fleet" : "Weapon"}
        totalLabel={side === "ours" ? "All our weapons" : "All their weapons"}
        ships={single ? shipCounter(view, side) : undefined}
        opts={opts}
        estimates={estimates}
        share="damage"
        titles={{
          share: `Share of ${who} damage`,
          hit: `${who === "our" ? "Our" : "Their"} shots that hit`,
          dodged: `${who === "our" ? "Our" : "Their"} shots the target dodged`,
          missed: `${who === "our" ? "Our" : "Their"} shots that missed`,
          shots: "Shots that reached a target",
        }}
      />
    </>
  );
}

export function DefenseSection({ view, parts, opts, setOpts, single, estimates }: SectionProps) {
  const [side, setSide] = useStoredState<Side>("battleDefenseSide", "ours");
  const [group, setGroup] = useStoredState<Group>("battleDefenseGroup", "fleet");
  const hits = side === "ours" ? parts.onUs : parts.onThem;
  const nodes = breakdown(hits, LEVELS[group], groupKeys(view, side));
  const lost = (side === "ours" ? view.ours : view.theirs).reduce((n, f) => n + lostIn(f), 0);
  const by = side === "ours" ? "their" : "our";

  return (
    <>
      <div className="toolbar">
        <Segmented
          label="Side"
          value={side}
          options={[
            ["ours", "Our ships", "What our ships took, and which layers soaked it"],
            ["theirs", "Their ships", "What their ships took from us"],
          ]}
          onChange={setSide}
        />
        <Segmented label="Group by" value={group} options={GROUPS} onChange={setGroup} />
        <CellOptions opts={opts} set={setOpts} />
      </div>
      <p className="note">
        {side === "ours" ? (
          <>
            Shots, hits and dodges per design are recorded. Damage taken per design is split from
            each enemy weapon's damage by the hits each design took, and across our fleets by how
            many of the design each flies
          </>
        ) : (
          <>
            Damage per enemy fleet and shots per class are recorded. Damage per class is split by
            the hits each class took
          </>
        )}
        {estimates ? ": those show in italics." : ": turn on estimates above to see those."}{" "}
        {lost > 0 && (
          <>
            {side === "ours" ? "We" : "They"} lost{" "}
            <b className={side === "ours" ? "bad" : "good"}>{lost}</b> ship{lost === 1 ? "" : "s"}.
          </>
        )}
      </p>
      <FireTable
        view={view}
        side={side}
        nodes={nodes}
        heading={
          group === "weapon"
            ? `${by === "their" ? "Their" : "Our"} weapon`
            : side === "ours"
              ? HEADING[group]
              : group === "ship"
                ? "Their class"
                : "Their fleet"
        }
        totalLabel={side === "ours" ? "All fire on our ships" : "All fire on their ships"}
        ships={single ? shipCounter(view, side) : undefined}
        opts={opts}
        estimates={estimates}
        share="shots"
        titles={{
          share: `Share of ${by} shots aimed at it`,
          hit: `${by === "their" ? "Their" : "Our"} shots at it that hit`,
          dodged: "Shots at it that it dodged",
          missed: "Shots at it that missed",
          shots: `${by === "their" ? "Their" : "Our"} shots aimed at it`,
        }}
      />
    </>
  );
}
