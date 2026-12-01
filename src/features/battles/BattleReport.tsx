// One battle: a header with the score, then three sections to jump between. Summary (each
// side, its fleets, their ships), Damage (who dealt it, by weapon, ship or fleet) and Defenses
// (who drew fire and what it cost them). Every table opens onto the level below.
import { type ReactNode, useMemo } from "react";
import { useStoredState } from "@/app/prefs";
import { type CombatView, layerShares, lostIn, shipsIn } from "./analysis";
import type { CellOpts, Colour } from "./cells";
import type { Show } from "./cellValue";
import { useComponents, useLoadouts, usePowerBefore } from "./data";
import { lookupFrom } from "./designs";
import { EstimateToggle, useEstimates } from "./estimates";
import { DamageSection, DefenseSection } from "./FireSections";
import { ForcesSection } from "./ForcesSection";
import { num, reasonLabel } from "./format";
import { combatParts, type Parts } from "./parts";
import { slotsMissing, withSlots } from "./slots";
import type { BattleRecord, DesignLoadout } from "./types";

export interface Combat {
  /** The battles' fire cut into slices. */
  parts: Parts;
  /** Our design loadouts: who carries what, for the split and for "equipped on our ships". */
  loadouts: DesignLoadout[];
}

const NONE: DesignLoadout[] = [];

/** Our design loadouts for these battles, and their fire cut into slices. */
export function useCombat(battles: BattleRecord[]): Combat {
  const rows = useLoadouts(battles[0]?.playthroughId) ?? NONE;
  return useMemo(() => {
    const designs = Object.assign({}, ...battles.map((b) => b.designs));
    return { parts: combatParts(battles, lookupFrom(rows, designs)), loadouts: rows };
  }, [battles, rows]);
}

const sectionId = (id: string) => `battle-section-${id}`;

/** Buttons that jump to each section, and report-wide switches; sticky, so they stay in reach. */
export function SectionNav({
  sections,
  children,
}: {
  sections: [string, string][];
  children?: ReactNode;
}) {
  return (
    <nav className="secnav" aria-label="Sections">
      {sections.map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() =>
            document
              .getElementById(sectionId(id))
              ?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
        >
          {label}
        </button>
      ))}
      {children}
    </nav>
  );
}

export function Section({
  id,
  title,
  sub,
  children,
}: {
  id: string;
  title: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <section className="bsec" id={sectionId(id)}>
      <h3 className="bsec-title">
        {title} <span className="sub">{sub}</span>
      </h3>
      {children}
    </section>
  );
}

/** Damage and Defenses, with the cell options both share. */
export function CombatSections({
  view,
  combat,
  single,
  estimates,
}: {
  view: CombatView;
  combat: Combat;
  single: boolean;
  estimates: boolean;
}) {
  const [show, setShow] = useStoredState<Show>("battleShow", "rawCol");
  const [colour, setColour] = useStoredState<Colour>("battleColour", "eff");
  const [bars, setBars] = useStoredState<"on" | "off">("battleBars", "off");
  const opts: CellOpts = { show, colour, bars: bars === "on" };
  const setOpts = (o: CellOpts) => {
    setShow(o.show);
    setColour(o.colour);
    setBars(o.bars ? "on" : "off");
  };
  const props = { view, ...combat, opts, setOpts, single, estimates };
  return (
    <>
      <Section id="damage" title="Damage" sub="Who dealt it, and how well it suited what it hit">
        <DamageSection {...props} />
      </Section>
      <Section
        id="defenses"
        title="Defenses"
        sub="Who drew fire, how much they dodged, and which layers soaked it"
      >
        <DefenseSection {...props} />
      </Section>
    </>
  );
}

/** A view with weapon slot sizes from the game data, and a note when that data is too old. */
export function useSlots<V extends CombatView>(view: V): [V, ReactNode] {
  const components = useComponents();
  const withSizes = useMemo(() => withSlots(view, components), [view, components]);
  const note = slotsMissing(components) ? (
    <p className="note">
      Weapon slot sizes need newer game data: <a href="#setup">Setup</a> → drop the Stellaris folder
      again.
    </p>
  ) : null;
  return [withSizes, note];
}

function EnemyChips({ battle }: { battle: BattleRecord }) {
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

/** The header's numbers: ships, damage both ways, losses. */
export function Score({ view }: { view: CombatView }) {
  const count = (list: typeof view.ours, f: typeof shipsIn) => list.reduce((n, x) => n + f(x), 0);
  const ourLost = count(view.ours, lostIn);
  const theirLost = count(view.theirs, lostIn);
  return (
    <div className="score">
      <div>
        <span className="k">Ships (us / them)</span>
        <span className="v">
          {num(count(view.ours, shipsIn))} / {num(count(view.theirs, shipsIn))}
        </span>
      </div>
      <div>
        <span className="k">Damage dealt</span>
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
  );
}

export function BattleReport({ battle }: { battle: BattleRecord }) {
  const before = usePowerBefore(battle);
  const battles = useMemo(() => [battle], [battle]);
  const combat = useCombat(battles);
  const [view, slotNote] = useSlots<CombatView>(battle);
  const [estimates, setEstimates] = useEstimates();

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
        <Score view={view} />
      </header>
      <SectionNav
        sections={[
          ["summary", "Summary"],
          ["damage", "Damage"],
          ["defenses", "Defenses"],
        ]}
      >
        <EstimateToggle on={estimates} set={setEstimates} />
      </SectionNav>
      {slotNote}

      <Section
        id="summary"
        title="Summary"
        sub="Each side, then its fleets, then their ships: ▸ opens a row"
      >
        <ForcesSection
          view={view}
          parts={combat.parts}
          before={before}
          afterDate={battle.sourceDate}
          estimates={estimates}
        />
        {!before && (
          <p className="note">
            <b>Power before</b> comes from the newest imported save dated before {battle.startDate}.
            None is imported for this playthrough yet: import an older autosave, or set autosaves to
            monthly in the game settings so there is always one close to a battle.{" "}
            <b>Power after</b> is from {battle.sourceSave} ({battle.sourceDate}
            ), after any repairs and reinforcements since.
          </p>
        )}
      </Section>

      <CombatSections view={view} combat={combat} single estimates={estimates} />
      <footer className="note">
        Efficiency = damage dealt ÷ the weapon's base damage on that layer (over 100% = strong
        against that layer). Hit / Dodged / Missed are per shot. The game records damage per weapon
        and enemy fleet; numbers in italics are estimates split from that.
      </footer>
    </section>
  );
}
