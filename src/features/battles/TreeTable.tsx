// An expandable tree of damage rows: a group (weapon, ship, fleet) and the levels below it,
// with hull / armor / shields cells, share, and hit / dodge / miss rates.
import { Fragment, type ReactNode } from "react";
import { ExpandAll, TreeCell, useExpansion } from "@/app/tree";
import { Damage, Shots } from "./analysis";
import type { BreakdownNode } from "./breakdown";
import { type CellOpts, DmgCell, type Scale, ShareBar, ShotCells, scaleOf } from "./cells";
import { known } from "./estimates";
import { LAYER_ICON, LAYER_LABEL, num } from "./format";
import { StatIcon } from "./icons";
import { LAYERS } from "./types";

export interface TreeTableProps {
  nodes: BreakdownNode[];
  /** First column's header: what the top level groups by. */
  heading: string;
  totalLabel: string;
  label: (n: BreakdownNode, depth: number) => ReactNode;
  /** Ships in a group, when it can be counted (single battles). */
  ships?: (n: BreakdownNode) => number | null;
  opts: CellOpts;
  /** Show values split off a recorded total (in italics), or leave them blank. */
  estimates: boolean;
  /** Share column: of all damage, or of all shots (who drew fire). */
  share: "damage" | "shots";
  titles: { share: string; hit: string; dodged: string; missed: string; shots: string };
}

export function TreeTable(props: TreeTableProps) {
  const { nodes, opts, share, titles, ships, estimates } = props;
  const x = useExpansion();
  const total = { damage: new Damage(), shots: new Shots() };
  for (const n of nodes) {
    total.damage.add(n.damage);
    total.shots.add(n.shots);
  }
  const scale: Scale = scaleOf(total.damage, nodes);
  const shareOf = (n: { damage: Damage; shots: Shots }) =>
    share === "damage"
      ? n.damage.total / (total.damage.total || 1)
      : n.shots.total / (total.shots.total || 1);

  const rows = (list: BreakdownNode[], depth: number): ReactNode =>
    list.map((n) => {
      const open = x.open.has(n.key);
      const count = ships?.(n);
      const dmg = known(n.dmgExact, estimates);
      const shots = known(n.shotsExact, estimates);
      return (
        <Fragment key={n.key}>
          <tr className={depth ? `sub d${depth}` : undefined}>
            <td className="wcol">
              <TreeCell
                depth={depth}
                open={open}
                hasChildren={n.children.length > 0}
                onToggle={() => x.toggle(n.key)}
              >
                {props.label(n, depth)}
              </TreeCell>
            </td>
            {ships && <td className="n">{count ? num(count) : ""}</td>}
            {LAYERS.map((l) => (
              <DmgCell key={l} d={n.damage} layer={l} scale={scale} opts={opts} known={dmg} />
            ))}
            <DmgCell d={n.damage} layer={null} scale={scale} opts={opts} known={dmg} />
            <ShareBar value={shareOf(n)} known={share === "damage" ? dmg : shots} />
            <ShotCells s={n.shots} known={shots} />
          </tr>
          {open && rows(n.children, depth + 1)}
        </Fragment>
      );
    });

  return (
    <div className="scroll">
      <table className="grid weapons tree-table">
        <thead>
          <tr>
            <th className="wcol">
              {props.heading} <ExpandAll nodes={nodes} x={x} />
            </th>
            {ships && (
              <th className="n" title="Ships after the battle (ours) or in it (theirs)">
                Ships
              </th>
            )}
            {LAYERS.map((l) => (
              <th key={l} className="n">
                <StatIcon sprite={LAYER_ICON[l]} />
                {LAYER_LABEL[l]}
              </th>
            ))}
            <th className="n">
              <StatIcon sprite="GFX_combat_stat_damage_total" />
              Total
            </th>
            <th className="n" title={titles.share}>
              Share
            </th>
            <th className="n" title={titles.hit}>
              <StatIcon sprite="GFX_combat_stat_projectiles_hit" />
              Hit
            </th>
            <th className="n" title={titles.dodged}>
              <StatIcon sprite="GFX_combat_stat_projectiles_evaded" />
              Dodged
            </th>
            <th className="n" title={titles.missed}>
              Missed
            </th>
            <th className="n" title={titles.shots}>
              Shots
            </th>
          </tr>
          <tr className="totals">
            <th className="wcol">{props.totalLabel}</th>
            {ships && <th className="n" />}
            {LAYERS.map((l) => (
              <DmgCell key={l} d={total.damage} layer={l} scale={scale} opts={opts} strong />
            ))}
            <DmgCell d={total.damage} layer={null} scale={scale} opts={opts} strong />
            <ShareBar value={1} strong />
            <ShotCells s={total.shots} strong />
          </tr>
        </thead>
        <tbody>{rows(nodes, 0)}</tbody>
      </table>
    </div>
  );
}
