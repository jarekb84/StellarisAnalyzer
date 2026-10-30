import { type ReactNode, useState } from "react";
import { type DamageRow, LAYERS, type Layer, type Layered, type ShotRow } from "@/domain/types";
import {
  type CombatView,
  Damage,
  damageByFleet,
  damageByWeapon,
  lostIn,
  type Shots,
  shipsIn,
  shotsByDesign,
  shotsByWeapon,
  totalDamage,
  totalShots,
} from "./analysis";
import { LAYER_ICON, LAYER_LABEL, num, pct } from "./format";
import { StatIcon, WeaponIcon } from "./icons";

type Mode = "raw" | "share" | "eff";
const MODES: [Mode, string][] = [
  ["raw", "Damage"],
  ["share", "% of all damage"],
  ["eff", "Efficiency vs that layer"],
];

function DmgCell({
  d,
  layer,
  grand,
  peak,
  mode,
  strong,
}: {
  d: Damage;
  layer: Layer | null;
  grand: number;
  peak: number;
  mode: Mode;
  strong?: boolean;
}) {
  const dealt = layer ? d.dealt[layer] : d.total;
  const eff = layer ? d.efficiency(layer) : d.efficiency();
  const Tag = strong ? "th" : "td";
  if (dealt < 1) return <Tag className="dmg muted">·</Tag>;
  const effCls = eff === null ? "" : eff >= 1.15 ? "good" : eff <= 0.85 ? "bad" : "ok";
  const heat = peak ? Math.min(dealt / peak, 1) : 0;
  const style =
    mode === "eff" ? undefined : { background: `rgba(63,193,201,${(heat * 0.35).toFixed(3)})` };
  const text = mode === "raw" ? num(dealt) : mode === "share" ? pct(dealt / grand) : pct(eff);
  return (
    <Tag className={`dmg ${mode === "eff" ? `eff-${effCls}` : ""}`} style={style}>
      {text}
    </Tag>
  );
}

function ShotCells({ s, strong }: { s: Shots | undefined; strong?: boolean }) {
  const Tag = strong ? "th" : "td";
  if (!s?.total) {
    return (
      <>
        {[0, 1, 2, 3].map((i) => (
          <Tag key={i} className="n muted">
            —
          </Tag>
        ))}
      </>
    );
  }
  return (
    <>
      <Tag className="n">{pct(s.ratio("hits"))}</Tag>
      <Tag className="n">{pct(s.ratio("evades"))}</Tag>
      <Tag className="n">{pct(s.ratio("misses"))}</Tag>
      <Tag className="n muted">{s.total.toLocaleString()}</Tag>
    </>
  );
}

export function ShareBar({ value }: { value: number }) {
  return (
    <td className="n share">
      <div className="bar" style={{ width: `${Math.min(value * 100, 100).toFixed(1)}%` }} />
      <span>{pct(value)}</span>
    </td>
  );
}

/** One side's weapons × hull/armor/shields, with a totals row and three ways to read the cells. */
export function WeaponTable({
  view,
  damage,
  shots,
  side,
}: {
  view: CombatView;
  damage: DamageRow[];
  shots: ShotRow[];
  side: string;
}) {
  const [mode, setMode] = useState<Mode>("raw");
  const byWeapon = [...damageByWeapon(damage)].sort((a, b) => b[1].total - a[1].total);
  const shotMap = shotsByWeapon(shots);
  const total = totalDamage(damage);
  const grand = total.total || 1;
  let peak = 1;
  for (const [, d] of byWeapon) for (const l of LAYERS) peak = Math.max(peak, d.dealt[l]);
  const silent = [...shotMap.keys()].filter((k) => !byWeapon.some(([w]) => w === k)).sort();

  return (
    <>
      <div className="modebar">
        Show:
        {MODES.map(([m, label]) => (
          <button
            key={m}
            type="button"
            className={mode === m ? "on" : ""}
            onClick={() => setMode(m)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="scroll">
        <table className="grid weapons">
          <thead>
            <tr>
              <th className="wcol">Weapon ({side})</th>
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
              <th className="n">Share</th>
              <th className="n">
                <StatIcon sprite="GFX_combat_stat_projectiles_hit" />
                Hit
              </th>
              <th className="n">
                <StatIcon sprite="GFX_combat_stat_projectiles_evaded" />
                Dodged
              </th>
              <th className="n">Missed</th>
              <th className="n">Shots</th>
            </tr>
            <tr className="totals">
              <th className="wcol">All weapons</th>
              {LAYERS.map((l) => (
                <DmgCell key={l} d={total} layer={l} grand={grand} peak={0} mode={mode} strong />
              ))}
              <DmgCell d={total} layer={null} grand={grand} peak={0} mode={mode} strong />
              <th className="n">100%</th>
              <ShotCells s={totalShots(shots)} strong />
            </tr>
          </thead>
          <tbody>
            {byWeapon.map(([key, d]) => {
              const w = view.weapons[key];
              return (
                <tr key={key}>
                  <td className="wcol">
                    <WeaponIcon weapon={w} />
                    <span className="wname">{w?.name ?? key}</span>
                    {w?.damageType && (
                      <span className={`tag t-${w.damageType}`}>
                        {w.damageType.replaceAll("_", " ")}
                      </span>
                    )}
                  </td>
                  {LAYERS.map((l) => (
                    <DmgCell key={l} d={d} layer={l} grand={grand} peak={peak} mode={mode} />
                  ))}
                  <DmgCell d={d} layer={null} grand={grand} peak={0} mode={mode} />
                  <ShareBar value={d.total / grand} />
                  <ShotCells s={shotMap.get(key)} />
                </tr>
              );
            })}
            {silent.map((key) => (
              <tr
                key={key}
                className="muted"
                title="Fired, but never connected (e.g. every missile shot down)"
              >
                <td className="wcol">
                  <WeaponIcon weapon={view.weapons[key]} />
                  <span className="wname">{view.weapons[key]?.name ?? key}</span>
                </td>
                {[0, 1, 2, 3, 4].map((i) => (
                  <td key={i} className="n">
                    ·
                  </td>
                ))}
                <ShotCells s={shotMap.get(key)} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function LayerStrip({ shares, caption }: { shares: Layered; caption: string }) {
  return (
    <>
      <div className="strip-cap">{caption}</div>
      <div className="strip">
        {(["shields", "armor", "hitpoints"] as const).map((l) => (
          <div
            key={l}
            className={`seg s-${l}`}
            style={{ flex: Math.max(shares[l], 0.0001) }}
            title={`${LAYER_LABEL[l]} ${pct(shares[l])}`}
          >
            {LAYER_LABEL[l]} {pct(shares[l])}
          </div>
        ))}
      </div>
    </>
  );
}

export function Insights({ items }: { items: ReactNode[] }) {
  if (!items.length) return null;
  return (
    <ul className="insights">
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: insights are a fixed, derived list
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

/** Our designs the enemy shot at: who drew fire and how well they dodged. */
export function OurDesignsTable({ view, showShips }: { view: CombatView; showShips: boolean }) {
  const groups = shotsByDesign(view, view.shotsIn);
  const ships = new Map<string, number>();
  for (const f of view.ours)
    for (const d of f.designsAfter) ships.set(d.design, (ships.get(d.design) ?? 0) + d.count);
  const all = groups.reduce((n, g) => n + g.shots.total, 0) || 1;
  if (!groups.length)
    return <p className="note">No enemy shots were recorded against our ships.</p>;
  return (
    <div className="scroll">
      <table className="grid">
        <thead>
          <tr>
            <th>Our design</th>
            <th>Size</th>
            {showShips && <th className="n">Ships after</th>}
            <th className="n">Shots at it</th>
            <th className="n">Share of enemy fire</th>
            {showShips && <th className="n">Shots / ship</th>}
            <th className="n">Hit</th>
            <th className="n">Dodged</th>
            <th className="n">Missed</th>
            <th>Shot at by</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => {
            const n = [...g.designIds].reduce((sum, id) => sum + (ships.get(id) ?? 0), 0);
            const threats = [...g.byWeapon].sort((a, b) => b[1] - a[1]).slice(0, 3);
            return (
              <tr key={g.key}>
                <td>{g.name}</td>
                <td>{g.size}</td>
                {showShips && <td className="n">{n || "—"}</td>}
                <td className="n">{g.shots.total.toLocaleString()}</td>
                <ShareBar value={g.shots.total / all} />
                {showShips && <td className="n">{n ? num(g.shots.total / n) : "—"}</td>}
                <td className="n">{pct(g.shots.ratio("hits"))}</td>
                <td className="n">{pct(g.shots.ratio("evades"))}</td>
                <td className="n">{pct(g.shots.ratio("misses"))}</td>
                <td className="small">
                  {threats.map(([t, c], i) => (
                    <span key={t} className="threat">
                      {i > 0 && ", "}
                      <WeaponIcon weapon={view.weapons[t]} small />
                      {view.weapons[t]?.name ?? t} {c.toLocaleString()}
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Enemy classes we shot at. Class names and hulls only: loadouts stay behind intel. */
export function EnemyDesignsTable({ view, showFleets }: { view: CombatView; showFleets: boolean }) {
  const groups = shotsByDesign(view, view.shotsOut);
  const all = groups.reduce((n, g) => n + g.shots.total, 0) || 1;
  if (!groups.length) return <p className="note">None of our shots were recorded.</p>;
  return (
    <div className="scroll">
      <table className="grid">
        <thead>
          <tr>
            <th>Enemy class</th>
            <th>Size</th>
            <th className="n">Our shots at it</th>
            <th className="n">Share of our fire</th>
            <th className="n">Hit</th>
            <th className="n">Dodged</th>
            <th className="n">Missed</th>
            {showFleets && <th>In fleets</th>}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.key}>
              <td>
                {g.name}
                {g.designIds.size > 1 && (
                  <span className="muted small"> ({g.designIds.size} versions)</span>
                )}
              </td>
              <td>{g.size}</td>
              <td className="n">{g.shots.total.toLocaleString()}</td>
              <ShareBar value={g.shots.total / all} />
              <td className="n">{pct(g.shots.ratio("hits"))}</td>
              <td className="n">{pct(g.shots.ratio("evades"))}</td>
              <td className="n">{pct(g.shots.ratio("misses"))}</td>
              {showFleets && (
                <td className="small">
                  {[...g.fleets]
                    .sort((a, b) => a - b)
                    .map((i) => view.theirs[i]?.name)
                    .filter(Boolean)
                    .join(", ")}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EnemyFleetTable({ view }: { view: CombatView }) {
  const out = damageByFleet(view.dmgOut);
  const inc = damageByFleet(view.dmgIn);
  return (
    <div className="scroll">
      <table className="grid">
        <thead>
          <tr>
            <th>Enemy fleet</th>
            <th className="n">Ships</th>
            <th className="n">Lost</th>
            <th className="n">We dealt: Shields</th>
            <th className="n">Armor</th>
            <th className="n">Hull</th>
            <th className="n">Total</th>
            <th className="n">They dealt to us</th>
            <th className="n">Their missiles we shot down</th>
          </tr>
        </thead>
        <tbody>
          {view.theirs.map((f, i) => {
            const o = out.get(i) ?? new Damage();
            const kills = view.pdOut
              .filter((k) => k.fleet === i)
              .reduce((n, k) => n + (k.counts.missile ?? 0), 0);
            const lost = lostIn(f);
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: the index is the fleet's identity in this battle's rows
              <tr key={`${f.id}-${i}`}>
                <td>
                  {f.name} <span className="muted small">{f.countryName}</span>
                </td>
                <td className="n">{shipsIn(f)}</td>
                <td className={`n ${lost ? "good" : "muted"}`}>{lost}</td>
                <td className="n">{num(o.dealt.shields)}</td>
                <td className="n">{num(o.dealt.armor)}</td>
                <td className="n">{num(o.dealt.hitpoints)}</td>
                <td className="n">
                  <b>{num(o.total)}</b>
                </td>
                <td className="n">{num((inc.get(i) ?? new Damage()).total)}</td>
                <td className="n">{kills.toLocaleString()}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
