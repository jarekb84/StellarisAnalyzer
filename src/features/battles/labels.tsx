// Row labels for the battle trees: a side, a fleet (with its admiral), a design or class
// (name and hull), a weapon (icon, name, damage type), or a group the save can't place.
import type { Level, Side } from "./breakdown";
import { WeaponIcon } from "./icons";
import type { DesignInfo, FleetRecord, WeaponInfo } from "./types";

export interface LabelSource {
  ours: FleetRecord[];
  theirs: FleetRecord[];
  designs: Record<string, DesignInfo>;
  weapons: Record<string, WeaponInfo>;
}

const UNPLACED: Record<Side, Record<"fleet" | "design", [string, string]>> = {
  ours: {
    fleet: [
      "Not matched to a fleet",
      "No surviving fleet of ours carries this: ships lost in the battle, allies' ships, or designs no imported save showed.",
    ],
    design: [
      "Not matched to a ship",
      "No surviving ship of ours carries this, or no hit on record ties it to one of our designs.",
    ],
  },
  theirs: {
    fleet: ["Unknown fleet", "Not tied to one of their fleets."],
    design: [
      "Class unknown",
      "No hit on record ties this damage to a class (often missiles or strike craft).",
    ],
  },
};

function FleetName({ fleet, side }: { fleet: FleetRecord; side: Side }) {
  const admiral = fleet.leader
    ? `Admiral ${fleet.leader}${fleet.traits.length ? ` (${fleet.traits.join(", ")})` : ""}`
    : "No admiral";
  return (
    <span title={admiral}>
      {fleet.name}
      {side === "theirs" && <span className="muted small"> {fleet.countryName}</span>}
    </span>
  );
}

/** The slot letters the ship designer uses, and what each means. */
const SLOTS: Record<string, [string, string]> = {
  small: ["S", "Small slot"],
  medium: ["M", "Medium slot"],
  large: ["L", "Large slot"],
  extra_large: ["X", "Extra large slot"],
  titanic: ["T", "Titan slot"],
  torpedo: ["G", "Guided (torpedo) slot"],
  point_defence: ["P", "Point-defense slot"],
  planet_killer: ["W", "World cracker slot"],
};

function SlotTag({ weapon }: { weapon: WeaponInfo | undefined }) {
  if (!weapon?.slot) return null;
  // Hangars fit large slots but the designer marks them H.
  const [letter, title] =
    weapon.kind === "strike_craft" ? ["H", "Hangar"] : (SLOTS[weapon.slot] ?? []);
  if (!letter) return null;
  return (
    <span className="slot" title={title}>
      {letter}
    </span>
  );
}

function WeaponName({ weapon, id }: { weapon: WeaponInfo | undefined; id: string }) {
  return (
    <>
      <WeaponIcon weapon={weapon} small />
      <span className="wname">{weapon?.name ?? id}</span>
      <SlotTag weapon={weapon} />
      {weapon?.damageType && (
        <span className={`tag t-${weapon.damageType}`}>
          {weapon.damageType.replaceAll("_", " ")}
        </span>
      )}
    </>
  );
}

/** The label for a tree row. `side` is whose fleets and designs the row is about. */
export function RowLabel({
  level,
  id,
  side,
  src,
}: {
  level: Level | "side";
  id: string;
  side: Side;
  src: LabelSource;
}) {
  if (level === "side") return <b>{side === "ours" ? "Our forces" : "Enemy forces"}</b>;
  if (level === "weapon") return <WeaponName weapon={src.weapons[id]} id={id} />;
  const fleet = level === "fleet" ? (side === "ours" ? src.ours : src.theirs)[Number(id)] : null;
  const design = level === "design" && id ? src.designs[id] : null;
  if (fleet) return <FleetName fleet={fleet} side={side} />;
  if (design || (level === "design" && id))
    return (
      <span>
        {design?.name ?? `Design #${id}`} <span className="muted small">{design?.size}</span>
      </span>
    );
  const [text, title] = UNPLACED[side][level];
  return (
    <span className="muted unplaced" title={title}>
      {text}
    </span>
  );
}
