import type { BattleRecord } from "@/domain/types";
import { damageByWeapon, layerShares, lostIn, mergeBattles } from "./analysis";
import { CombatSections } from "./BattleReport";
import { num, pct } from "./format";
import type { BattleGroup } from "./grouping";
import { WeaponIcon } from "./icons";

function MiniStrip({ battle }: { battle: BattleRecord }) {
  const { shares, total } = layerShares(battle.dmgOut);
  if (!total.total) return <span className="muted">—</span>;
  return (
    <div
      className="ministrip"
      title={`Shields ${pct(shares.shields)} · Armor ${pct(shares.armor)} · Hull ${pct(shares.hitpoints)}`}
    >
      {(["shields", "armor", "hitpoints"] as const).map((l) => (
        <div key={l} className={`s-${l}`} style={{ flex: Math.max(shares[l], 0.0001) }} />
      ))}
    </div>
  );
}

function TopWeapon({ battle }: { battle: BattleRecord }) {
  const [key, d] =
    [...damageByWeapon(battle.dmgIn)].sort((a, b) => b[1].total - a[1].total)[0] ?? [];
  if (!key || !d) return <span className="muted">—</span>;
  const total = layerShares(battle.dmgIn).total.total || 1;
  return (
    <>
      <WeaponIcon weapon={battle.weapons[key]} small />
      {battle.weapons[key]?.name ?? key} <span className="muted">{pct(d.total / total)}</span>
    </>
  );
}

/** Everything fought against one species / empire / war / system, merged, plus how it changed over time. */
export function GroupReport({
  group,
  onSelect,
}: {
  group: BattleGroup;
  onSelect: (battle: BattleRecord) => void;
}) {
  const view = mergeBattles(group.battles);
  const ourLost = group.battles.reduce((n, b) => n + b.ours.reduce((m, f) => m + lostIn(f), 0), 0);
  const theirLost = group.battles.reduce(
    (n, b) => n + b.theirs.reduce((m, f) => m + lostIn(f), 0),
    0,
  );
  const first = group.battles[group.battles.length - 1];
  const last = group.battles[0];

  return (
    <section className="battle">
      <header className="bhead">
        <div>
          <h2>
            {group.label} <span className="muted">· {group.battles.length} battle(s)</span>
          </h2>
          <div className="muted small">
            {group.sub && <>{group.sub} · </>}
            {first?.startDate} → {last?.endDate}
          </div>
        </div>
        <div className="score">
          <div>
            <span className="k">Our damage dealt</span>
            <span className="v">{num(layerShares(view.dmgOut).total.total)}</span>
          </div>
          <div>
            <span className="k">Damage taken</span>
            <span className="v">{num(layerShares(view.dmgIn).total.total)}</span>
          </div>
          <div>
            <span className="k">Ships lost (us / them)</span>
            <span className="v">
              <span className={ourLost ? "bad" : ""}>{ourLost}</span> /{" "}
              <span className={theirLost ? "good" : ""}>{theirLost}</span>
            </span>
          </div>
        </div>
      </header>

      <h3>
        Battles{" "}
        <span className="sub">Watch the defense mix and their main weapon to see them adapt</span>
      </h3>
      <div className="scroll">
        <table className="grid clickable">
          <thead>
            <tr>
              <th>Date</th>
              <th>System</th>
              <th className="n">Lost (us / them)</th>
              <th className="n">Dealt</th>
              <th className="n">Taken</th>
              <th>Their defenses (where our damage landed)</th>
              <th>Their main weapon</th>
            </tr>
          </thead>
          <tbody>
            {group.battles.map((b) => {
              const ol = b.ours.reduce((n, f) => n + lostIn(f), 0);
              const tl = b.theirs.reduce((n, f) => n + lostIn(f), 0);
              return (
                <tr key={b.id} onClick={() => onSelect(b)}>
                  <td className="nowrap">{b.endDate}</td>
                  <td>{b.system}</td>
                  <td className="n">
                    <span className={ol ? "bad" : "muted"}>{ol}</span> /{" "}
                    <span className={tl ? "good" : "muted"}>{tl}</span>
                  </td>
                  <td className="n">{num(layerShares(b.dmgOut).total.total)}</td>
                  <td className="n">{num(layerShares(b.dmgIn).total.total)}</td>
                  <td>
                    <MiniStrip battle={b} />
                  </td>
                  <td className="small nowrap">
                    <TopWeapon battle={b} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <CombatSections view={view} single={false} />
    </section>
  );
}
