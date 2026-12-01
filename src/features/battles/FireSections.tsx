// The Damage and Defenses sections. Damage: each side's weapons and what they hit (ours also
// list the designs fitted with them), or their fleets and their weapons. Defenses: each side's
// ships and the fire they took, by ship, weapon or fleet. Controls sit right above the table they
// change; each child row says how it relates to its parent ("hit by", "hit").
import { useStoredState } from "@/app/prefs";
import { Segmented } from "@/app/Segmented";
import { type CombatView, layerShares, lostIn, shipsIn } from "./analysis";
import { type BreakdownNode, breakdown, groupKeys, type Level, type Side } from "./breakdown";
import { CellOptions, type CellOpts } from "./cells";
import { pct } from "./format";
import { defenseInsights, offenseInsights } from "./insights";
import { RowLabel } from "./labels";
import type { Parts } from "./parts";
import { TreeTable, type TreeTableProps } from "./TreeTable";
import { Insights, LayerStrip } from "./tables";
import type { DesignLoadout } from "./types";
import { type GroupId, ourWeaponTree, theirWeaponTree } from "./weaponTree";

type Group = "weapon" | "ship" | "fleet";

const DAMAGE_GROUPS: [Group, string, string][] = [
  ["weapon", "Weapon", "Each weapon, then what it hit"],
  ["fleet", "Fleet", "Each of their fleets, then its weapons"],
];

const DEFENSE_GROUPS: [Group, string, string][] = [
  ["ship", "Ship", "Each design, then the weapons that hit it"],
  ["weapon", "Weapon", "Each weapon, then the designs it hit"],
  ["fleet", "Fleet", "Each fleet, then its ships, then the weapons that hit them"],
];

const DEFENSE_LEVELS: Record<Group, Level[]> = {
  ship: ["design", "weapon"],
  weapon: ["weapon", "design"],
  fleet: ["fleet", "design", "weapon"],
};

const GROUP_LABEL: Record<GroupId, [string, string]> = {
  "on-them": [
    "Damage to their ships",
    "The classes it hit. Damage is recorded per enemy fleet; per class it's split by the hits each took.",
  ],
  "carried-by": [
    "Equipped on our ships",
    "Our designs fitted with it, from our ship designs, including ones that weren't in this battle. Ships: how many fought.",
  ],
};

export interface SectionProps {
  view: CombatView;
  parts: Parts;
  /** Our design loadouts, for the designs fitted with each weapon. */
  loadouts: DesignLoadout[];
  opts: CellOpts;
  setOpts: (o: CellOpts) => void;
  /** One battle: ship counts make sense (merged battles count a fleet once per battle). */
  single: boolean;
  /** Show values split off a recorded total. */
  estimates: boolean;
}

/** Ships in a row: a fleet's, our design's after the battle, or a fitted design's that fought. */
function shipCounter(view: CombatView, tableSide: Side) {
  return (n: BreakdownNode): number | null => {
    if (n.carry) return n.carry.ships || null;
    const side = n.side ?? tableSide;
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

type Verb = (n: BreakdownNode) => string | null;

function Label({
  n,
  depth,
  side,
  view,
  verb,
}: {
  n: BreakdownNode;
  depth: number;
  side: Side;
  view: CombatView;
  verb?: Verb;
}) {
  if (n.level === "group") {
    const [text, title] = GROUP_LABEL[n.id as GroupId];
    return (
      <span className="rel" title={title}>
        {text}
      </span>
    );
  }
  if (n.carry) {
    const size = view.designs[n.id]?.size;
    return (
      <span>
        {n.carry.name} {size && <span className="muted small">{size}</span>}{" "}
        <span className="muted small">
          ×{n.carry.perShip} each{n.carry.ships ? "" : " · not in this battle"}
        </span>
      </span>
    );
  }
  const v = depth > 0 ? verb?.(n) : null;
  return (
    <>
      {v && <span className="verb">{v}</span>}
      <RowLabel level={n.level} id={n.id} side={n.side ?? side} src={view} />
    </>
  );
}

function FireTable({
  view,
  side,
  verb,
  ...table
}: Omit<TreeTableProps, "label"> & { view: CombatView; side: Side; verb?: Verb }) {
  return (
    <TreeTable
      {...table}
      label={(n, depth) => <Label n={n} depth={depth} side={side} view={view} verb={verb} />}
    />
  );
}

export function DamageSection(props: SectionProps) {
  const { view, parts, loadouts, opts, setOpts, single, estimates } = props;
  const [side, setSide] = useStoredState<Side>("battleDamageSide", "ours");
  const [stored, setGroup] = useStoredState<Group>("battleDamageGroup", "weapon");
  // Which of our fleets fired isn't recorded: our weapons group by weapon only.
  const group: Group = side === "theirs" && stored === "fleet" ? "fleet" : "weapon";
  const nodes =
    side === "ours"
      ? ourWeaponTree(view, parts, loadouts)
      : theirWeaponTree(view, parts, group === "fleet" ? "fleet" : "weapon");
  const shares = layerShares(side === "ours" ? view.dmgOut : view.dmgIn);
  let unmatched = 0;
  for (const p of parts.ourFire) if (p.fleet < 0) unmatched += p.damage.total;
  const unmatchedShare = unmatched / (shares.total.total || 1);
  const who = side === "ours" ? "our" : "their";

  return (
    <>
      <LayerStrip
        shares={shares.shares}
        caption={side === "ours" ? "Where our damage landed" : "Where their damage landed on us"}
      />
      <Insights items={side === "ours" ? offenseInsights(view) : defenseInsights(view)} />
      <div className="toolbar">
        <Segmented
          label="Side"
          value={side}
          options={[
            ["ours", "Our weapons → their ships", "What we dealt, and how well it suited them"],
            ["theirs", "Their weapons → our ships", "What they dealt to us"],
          ]}
          onChange={setSide}
        />
        <Segmented
          label="Group by"
          value={group}
          options={DAMAGE_GROUPS}
          onChange={setGroup}
          disabled={
            side === "ours"
              ? {
                  fleet:
                    "The game doesn't record which of our fleets fired a weapon. The Summary splits it per fleet with estimates on.",
                }
              : undefined
          }
        />
        <CellOptions opts={opts} set={setOpts} />
      </div>
      <FireTable
        view={view}
        side={side}
        nodes={nodes}
        heading={
          side === "ours"
            ? "Our weapon ▸ what it hit, and our ships equipped with it"
            : group === "fleet"
              ? "Their fleet ▸ its weapons"
              : "Their weapon ▸ our ships it hit"
        }
        verb={side === "theirs" && group === "weapon" ? () => "hit" : undefined}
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
      {side === "ours" && (
        <p className="note">
          The game records our damage per weapon, not per ship or fleet. Equipped ships come from
          our ship designs; their share of a weapon's damage is{" "}
          {estimates
            ? "split by how many of it each fought with (in italics), so a fleet aura, admiral or experience doesn't show in it."
            : "shown only where it's certain (one design carries it); turn on estimates above to split the rest."}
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
    </>
  );
}

const DEFENSE_HEADING: Record<Side, Record<Group, string>> = {
  ours: {
    ship: "Our ship ▸ their weapons that hit it",
    weapon: "Their weapon ▸ our ships it hit",
    fleet: "Our fleet ▸ its ships ▸ their weapons that hit them",
  },
  theirs: {
    ship: "Their class ▸ our weapons that hit it",
    weapon: "Our weapon ▸ their classes it hit",
    fleet: "Their fleet ▸ its classes ▸ our weapons that hit them",
  },
};

export function DefenseSection({ view, parts, opts, setOpts, single, estimates }: SectionProps) {
  const [side, setSide] = useStoredState<Side>("battleDefenseSide", "ours");
  const [group, setGroup] = useStoredState<Group>("battleDefenseGroup", "fleet");
  const hits = side === "ours" ? parts.onUs : parts.onThem;
  const nodes = breakdown(hits, DEFENSE_LEVELS[group], groupKeys(view, side));
  const lost = (side === "ours" ? view.ours : view.theirs).reduce((n, f) => n + lostIn(f), 0);
  const by = side === "ours" ? "their" : "our";

  return (
    <>
      <div className="toolbar">
        <Segmented
          label="Side"
          value={side}
          options={[
            ["ours", "Our ships ← their fire", "What our ships took, and which layers soaked it"],
            ["theirs", "Their ships ← our fire", "What their ships took from us"],
          ]}
          onChange={setSide}
        />
        <Segmented label="Group by" value={group} options={DEFENSE_GROUPS} onChange={setGroup} />
        <CellOptions opts={opts} set={setOpts} />
      </div>
      <FireTable
        view={view}
        side={side}
        nodes={nodes}
        heading={DEFENSE_HEADING[side][group]}
        verb={(n) =>
          n.level === "weapon"
            ? "hit by"
            : n.level === "design" && group === "weapon"
              ? "hit"
              : null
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
    </>
  );
}
