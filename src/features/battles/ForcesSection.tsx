// The summary: each side, then its fleets, then their ships. Ships, losses, power, what each
// dealt and took, and how much of the enemy's fire it drew. Click a row to drill in.
import { Fragment, type ReactNode } from "react";
import { type CombatView, type Damage, lostIn, shipsIn } from "./analysis";
import { type ForceNode, forceSummary, type Side } from "./breakdown";
import { LAYER_LABEL, num, pct } from "./format";
import { RowLabel } from "./labels";
import type { Parts } from "./parts";
import { ExpandAll, TreeCell, useExpansion } from "./TreeTable";
import { type FleetRecord, LAYERS, type PowerSnapshot } from "./types";

const layersTitle = (d: Damage) =>
  LAYERS.map((l) => `${LAYER_LABEL[l]} ${num(d.dealt[l])}`).join(" · ");

function DamageValue({ d }: { d: Damage }) {
  return (
    <td className="n" title={layersTitle(d)}>
      {d.total >= 1 ? num(d.total) : ""}
    </td>
  );
}

export function ForcesSection({
  view,
  parts,
  before,
  afterDate,
}: {
  view: CombatView;
  parts: Parts;
  before: PowerSnapshot | null;
  afterDate: string;
}) {
  const x = useExpansion();
  const sides = forceSummary(view, parts);
  const fleetsOf = (n: ForceNode): FleetRecord[] => {
    const list = n.side === "ours" ? view.ours : view.theirs;
    return [...n.fleets].map((i) => list[i]).filter((f): f is FleetRecord => !!f);
  };
  const powerBefore = (fleets: FleetRecord[]) =>
    before ? fleets.reduce((s, f) => s + (before.fleets[f.id] ?? 0), 0) : null;
  const shotsTotal = (side: Side) => sides.find((s) => s.side === side)?.shotsAt.total || 1;

  const ships = (n: ForceNode): number | null => {
    if (n.level !== "design") return fleetsOf(n).reduce((s, f) => s + shipsIn(f), 0);
    if (n.side !== "ours") return null;
    let sum = 0;
    for (const f of fleetsOf(n))
      for (const d of f.designsAfter) if (n.designs.has(d.design)) sum += d.count;
    return sum || null;
  };

  const powerCells = (n: ForceNode): ReactNode => {
    if (n.level === "design") return [<td key="b" />, <td key="a" />];
    const fleets = fleetsOf(n);
    const pb = powerBefore(fleets);
    const after = fleets.reduce((s, f) => s + (f.alive ? (f.powerAfter ?? 0) : 0), 0);
    const gone = n.level === "fleet" && fleets.length === 1 && !fleets[0]?.alive;
    return [
      <td key="b" className="n">
        {pb === null ? (
          ""
        ) : pb ? (
          num(pb)
        ) : n.level === "fleet" ? (
          <span className="muted">not formed</span>
        ) : (
          ""
        )}
      </td>,
      <td key="a" className="n">
        {gone ? (
          <span className={n.side === "ours" ? "bad" : "good"}>destroyed</span>
        ) : after ? (
          num(after)
        ) : (
          ""
        )}
      </td>,
    ];
  };

  const rows = (list: ForceNode[], depth: number): ReactNode =>
    list.map((n) => {
      const open = x.open.has(n.key);
      const lost = n.level === "design" ? 0 : fleetsOf(n).reduce((s, f) => s + lostIn(f), 0);
      const count = ships(n);
      const enemy: Side = n.side === "ours" ? "theirs" : "ours";
      return (
        <Fragment key={n.key}>
          <tr className={depth ? `sub d${depth}` : "side-row"}>
            <td className="wcol">
              <TreeCell
                depth={depth}
                open={open}
                hasChildren={n.children.length > 0}
                onToggle={() => x.toggle(n.key)}
              >
                <RowLabel level={n.level} id={n.id} side={n.side} src={view} />
              </TreeCell>
            </td>
            <td className="n">{count ? num(count) : ""}</td>
            <td className={`n ${lost ? (n.side === "ours" ? "bad" : "good") : ""}`}>
              {lost || ""}
            </td>
            {powerCells(n)}
            <DamageValue d={n.dealt} />
            <DamageValue d={n.taken} />
            <td className="n">
              {n.level !== "side" && n.shotsAt.total >= 0.5
                ? pct(n.shotsAt.total / shotsTotal(n.side))
                : ""}
            </td>
            <td className="n" title={`${enemy === "ours" ? "Our" : "Their"} shots it dodged`}>
              {n.shotsAt.total >= 0.5 ? pct(n.shotsAt.ratio("evades")) : ""}
            </td>
          </tr>
          {open && rows(n.children, depth + 1)}
        </Fragment>
      );
    });

  return (
    <div className="scroll">
      <table className="grid tree-table forces">
        <thead>
          <tr>
            <th className="wcol">
              Force <ExpandAll nodes={sides} x={x} />
            </th>
            <th className="n" title="Ships in the battle; for our designs, ships after it">
              Ships
            </th>
            <th className="n">Lost</th>
            <th
              className="n"
              title={before ? `From ${before.saveName}` : "No earlier save imported"}
            >
              Power before{before && <span className="muted"> ({before.gameDate})</span>}
            </th>
            <th className="n">
              Power after <span className="muted">({afterDate})</span>
            </th>
            <th
              className="n"
              title="Damage dealt. Recorded per weapon; ≈ for our fleets and ships, each weapon's damage is split across the ships carrying it. Hover a value for hull, armor and shields."
            >
              Dealt
            </th>
            <th
              className="n"
              title="Damage taken. Recorded per enemy fleet; ≈ for our fleets, ships and their classes, split by the hits each took. Hover a value for hull, armor and shields."
            >
              Taken
            </th>
            <th className="n" title="Share of the enemy's shots aimed at it (recorded per design)">
              Drew fire
            </th>
            <th className="n" title="Share of the enemy's shots at it that it dodged">
              Dodged
            </th>
          </tr>
        </thead>
        <tbody>{rows(sides, 0)}</tbody>
      </table>
    </div>
  );
}
