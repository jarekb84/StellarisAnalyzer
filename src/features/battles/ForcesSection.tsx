// The summary: each side, then its fleets, then their ships. Ships, losses, power, what each
// dealt and took, and how much of the enemy's fire it drew. Click a row to drill in.
import { Fragment, type ReactNode } from "react";
import { type CombatView, type Damage, lostIn, shipsIn } from "./analysis";
import { type ForceNode, forceSummary, type Side } from "./breakdown";
import { HIDDEN_TIP, type Known, known } from "./estimates";
import { LAYER_LABEL, num, pct } from "./format";
import { RowLabel } from "./labels";
import type { Parts } from "./parts";
import { ExpandAll, TreeCell, useExpansion } from "./TreeTable";
import { type FleetRecord, LAYERS, type PowerSnapshot } from "./types";

const layersTitle = (d: Damage) =>
  LAYERS.map((l) => `${LAYER_LABEL[l]} ${num(d.dealt[l])}`).join(" · ");

function DamageValue({ d, k }: { d: Damage; k: Known }) {
  if (d.total < 1) return <td className="n" />;
  if (k === "hidden") return <td className="n" title={HIDDEN_TIP} />;
  const est = k === "estimated";
  return (
    <td className={est ? "n est" : "n"} title={`${est ? "≈ estimated · " : ""}${layersTitle(d)}`}>
      {num(d.total)}
    </td>
  );
}

/** A share or rate of the shots aimed at a row. */
function ShotValue({ value, k, title }: { value: number | null; k: Known; title: string }) {
  if (value === null) return <td className="n" />;
  if (k === "hidden") return <td className="n" title={HIDDEN_TIP} />;
  return (
    <td className={k === "estimated" ? "n est" : "n"} title={title}>
      {pct(value)}
    </td>
  );
}

export function ForcesSection({
  view,
  parts,
  before,
  afterDate,
  estimates,
}: {
  view: CombatView;
  parts: Parts;
  before: PowerSnapshot | null;
  afterDate: string;
  estimates: boolean;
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
      const shots = known(n.shotsFrom.exact, estimates);
      const aimed = n.shotsAt.total >= 0.5;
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
            <DamageValue d={n.dealt} k={known(n.dealtFrom.exact, estimates)} />
            <DamageValue d={n.taken} k={known(n.takenFrom.exact, estimates)} />
            <ShotValue
              value={n.level !== "side" && aimed ? n.shotsAt.total / shotsTotal(n.side) : null}
              k={shots}
              title={`Share of ${enemy === "ours" ? "our" : "their"} shots aimed at it`}
            />
            <ShotValue
              value={aimed ? n.shotsAt.ratio("evades") : null}
              k={shots}
              title={`${enemy === "ours" ? "Our" : "Their"} shots it dodged`}
            />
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
              title="Damage dealt. Recorded per weapon and enemy fleet; for our fleets and ships it's an estimate (see the switch above). Hover a value for hull, armor and shields."
            >
              Dealt
            </th>
            <th
              className="n"
              title="Damage taken. Recorded per enemy fleet; for their classes and our fleets and ships it's split by the hits each took (an estimate). Hover a value for hull, armor and shields."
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
