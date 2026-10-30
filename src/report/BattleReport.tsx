import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db/schema";
import type { BattleRecord, DesignInfo, FleetRecord, PowerSnapshot } from "@/domain/types";
import { type CombatView, layerShares, lostIn, shipsIn } from "./analysis";
import { num, reasonLabel } from "./format";
import { defenseInsights, offenseInsights } from "./insights";
import {
  EnemyDesignsTable,
  EnemyFleetTable,
  Insights,
  LayerStrip,
  OurDesignsTable,
  WeaponTable,
} from "./tables";

/** The latest imported save at or before the battle's start, if any. */
export function usePowerBefore(battle: BattleRecord): PowerSnapshot | null {
  const snaps = useLiveQuery(
    () => db.power.where("playthroughId").equals(battle.playthroughId).toArray(),
    [battle.playthroughId],
  );
  let best: PowerSnapshot | null = null;
  for (const s of snaps ?? []) {
    if (s.gameDate <= battle.startDate && (!best || s.gameDate > best.gameDate)) best = s;
  }
  return best;
}

function ForcesTable({
  fleets,
  ours,
  before,
  afterDate,
  designs,
}: {
  fleets: FleetRecord[];
  ours: boolean;
  before: PowerSnapshot | null;
  afterDate: string;
  designs: Record<string, DesignInfo>;
}) {
  const powerBefore = (f: FleetRecord) => before?.fleets[f.id] ?? null;
  const totalBefore = before ? fleets.reduce((n, f) => n + (powerBefore(f) ?? 0), 0) : null;
  const totalAfter = fleets.reduce((n, f) => n + (f.alive ? (f.powerAfter ?? 0) : 0), 0);
  return (
    <div className="scroll">
      <table className="grid">
        <thead>
          <tr>
            <th>Fleet</th>
            <th>Ships</th>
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
            {ours && <th>Designs after</th>}
            <th>Admiral</th>
          </tr>
        </thead>
        <tbody>
          {fleets.map((f) => {
            const lost = lostIn(f);
            const pb = powerBefore(f);
            return (
              <tr key={f.id}>
                <td>{f.name}</td>
                <td>{f.sizes.map((s) => `${s.count} ${s.name}`).join(", ")}</td>
                <td className={`n ${lost ? (ours ? "bad" : "good") : "muted"}`}>{lost}</td>
                <td className="n">
                  {before ? pb === null ? <span className="muted">not formed</span> : num(pb) : "—"}
                </td>
                <td className="n">
                  {f.alive ? (
                    num(f.powerAfter)
                  ) : (
                    <span className={ours ? "bad" : "good"}>destroyed</span>
                  )}
                </td>
                {ours && (
                  <td className="small">
                    {f.designsAfter
                      .map((d) => `${d.count}× ${designs[d.design]?.name ?? `#${d.design}`}`)
                      .join(", ")}
                  </td>
                )}
                <td className="small">
                  {f.leader ?? "—"}
                  {f.traits.length > 0 && (
                    <>
                      <br />
                      <span className="muted">{f.traits.join(", ")}</span>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
          <tr className="totals">
            <th>Total</th>
            <th>{fleets.reduce((n, f) => n + shipsIn(f), 0)} ships</th>
            <th className="n">{fleets.reduce((n, f) => n + lostIn(f), 0)}</th>
            <th className="n">{num(totalBefore)}</th>
            <th className="n">{num(totalAfter)}</th>
            {ours && <th />}
            <th />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function CombatSections({ view, single }: { view: CombatView; single: boolean }) {
  const out = layerShares(view.dmgOut);
  const inc = layerShares(view.dmgIn);
  return (
    <>
      <h3>
        Our weapons vs. their defenses{" "}
        <span className="sub">What our fire ran into tells you how their ships are built</span>
      </h3>
      <LayerStrip shares={out.shares} caption="Where our damage landed" />
      <Insights items={offenseInsights(view)} />
      <WeaponTable view={view} damage={view.dmgOut} shots={view.shotsOut} side="ours" />

      <h3>
        Their weapons vs. our defenses{" "}
        <span className="sub">What they shot, and which of our layers took it</span>
      </h3>
      <LayerStrip shares={inc.shares} caption="Where their damage landed on us" />
      <Insights items={defenseInsights(view)} />
      <WeaponTable view={view} damage={view.dmgIn} shots={view.shotsIn} side="theirs" />

      <h3>
        Our designs under fire{" "}
        <span className="sub">
          Which of our builds drew the enemy's shots, and how well they dodged
        </span>
      </h3>
      <OurDesignsTable view={view} showShips={single} />

      <h3>
        Enemy classes we engaged{" "}
        <span className="sub">Class names and hulls only; no loadouts</span>
      </h3>
      <EnemyDesignsTable view={view} showFleets={single} />

      {single && (
        <>
          <h3>By enemy fleet</h3>
          <EnemyFleetTable view={view} />
        </>
      )}
    </>
  );
}

export function EnemyChips({ battle }: { battle: BattleRecord }) {
  return (
    <div className="chips">
      {battle.enemies.map((e) => (
        <span key={e.countryId} className="chip">
          <b>{e.countryName}</b>
          {e.species && (
            <span className="muted">
              {" "}
              · {e.species}
              {e.speciesClass ? ` (${e.speciesClass})` : ""}
            </span>
          )}
          {e.war && <span className="muted"> · {e.war}</span>}
        </span>
      ))}
    </div>
  );
}

export function BattleReport({ battle }: { battle: BattleRecord }) {
  const before = usePowerBefore(battle);
  const ourLost = battle.ours.reduce((n, f) => n + lostIn(f), 0);
  const theirLost = battle.theirs.reduce((n, f) => n + lostIn(f), 0);
  const view: CombatView = battle;
  const dealt = layerShares(battle.dmgOut).total.total;
  const taken = layerShares(battle.dmgIn).total.total;

  return (
    <section className="battle">
      <header className="bhead">
        <div>
          <h2>
            Battle of {battle.system}{" "}
            <span className="muted">
              · {battle.startDate} → {battle.endDate}
            </span>
          </h2>
          <div className="muted small">Ended: {reasonLabel(battle.reason)}</div>
          <EnemyChips battle={battle} />
        </div>
        <div className="score">
          <div>
            <span className="k">Our damage dealt</span>
            <span className="v">{num(dealt)}</span>
          </div>
          <div>
            <span className="k">Damage taken</span>
            <span className="v">{num(taken)}</span>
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

      <h3>Forces</h3>
      <h4>Ours</h4>
      <ForcesTable
        fleets={battle.ours}
        ours
        before={before}
        afterDate={battle.sourceDate}
        designs={battle.designs}
      />
      <h4>Enemy</h4>
      <ForcesTable
        fleets={battle.theirs}
        ours={false}
        before={before}
        afterDate={battle.sourceDate}
        designs={battle.designs}
      />
      {!before && (
        <p className="note">
          <b>Power before</b> comes from the newest imported save dated before {battle.startDate}.
          None is imported for this playthrough yet: import an older autosave, or set autosaves to
          monthly in the game settings so there is always one close to a battle. <b>Power after</b>{" "}
          is from {battle.sourceSave} ({battle.sourceDate}), after any repairs and reinforcements
          since.
        </p>
      )}

      <CombatSections view={view} single />
      <footer className="note">
        Efficiency = damage dealt ÷ the weapon's base damage on that layer (over 100% = strong
        against that layer). Hit / Dodged / Missed are per shot. Which of our own fleets or ships
        fired each weapon is not recorded by the game.
      </footer>
    </section>
  );
}
