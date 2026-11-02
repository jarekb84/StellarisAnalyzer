// The Battles tool: per-weapon debriefs of every fleet battle, grouped by species, empire, war…
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo } from "react";
import type { Feature, FeatureProps } from "@/app/feature";
import { db } from "@/db/schema";
import type { ImportOutcome } from "@/import/importer";
import { BattleNav, useBattles } from "./BattleNav";
import { BattleReport } from "./BattleReport";
import { GroupReport } from "./GroupReport";
import { groupBattles } from "./grouping";
import { IconsContext } from "./icons";
import { battlePath, parseBattlePath } from "./path";

function Welcome() {
  return (
    <section className="setup">
      <h2>No battles yet</h2>
      <div className="card">
        <ol>
          <li>Fight a battle in Stellaris, then save (or wait for an autosave).</li>
          <li>
            Click <b>Import latest save</b> in the sidebar (choose your save games folder in{" "}
            <a href="#setup">Setup</a> first), or use <b>Open a save file</b>, or drop a{" "}
            <code>.sav</code> anywhere on this page. <b>All new</b> picks up every autosave you
            haven't imported.
          </li>
          <li>
            Battles appear on the left, grouped by the species you fought. Click a species to see
            every battle against it merged.
          </li>
        </ol>
        <p className="muted small">
          The game keeps combat stats for about two in-game months after a battle.
        </p>
      </div>
    </section>
  );
}

function BattlesMain({ playthroughId, path, go }: FeatureProps) {
  const battles = useBattles(playthroughId);
  const view = parseBattlePath(path);
  const iconRows = useLiveQuery(() => db.icons.toArray(), [], []);
  const icons = useMemo(() => new Map(iconRows.map((r) => [r.sprite, r.dataUrl])), [iconRows]);
  const selected = useLiveQuery(
    () => (view.kind === "battle" ? db.battles.get(view.id) : undefined),
    [path],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to top whenever the view changes
  useEffect(() => {
    document.querySelector(".content")?.scrollTo(0, 0);
  }, [path]);

  let body: React.ReactNode;
  if (view.kind === "battle" && selected) {
    body = <BattleReport key={selected.id} battle={selected} />;
  } else if (view.kind === "group") {
    const g = groupBattles(battles, view.mode).find((x) => x.key === view.key);
    if (g)
      body = (
        <GroupReport group={g} onSelect={(b) => go(battlePath({ kind: "battle", id: b.id }))} />
      );
  }
  body ??= battles.length ? (
    <p className="muted pad">Pick a battle, or a species to see every battle against it.</p>
  ) : (
    <Welcome />
  );
  return <IconsContext.Provider value={icons}>{body}</IconsContext.Provider>;
}

/** Land on the newest battle that wasn't known before, in whichever save it came from. */
async function afterImport(outcomes: ImportOutcome[]): Promise<string | null> {
  const fresh = await db.battles.bulkGet(outcomes.flatMap((o) => o.newBattleIds));
  const newest = fresh
    .filter((b) => b !== undefined)
    .sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
  return newest ? battlePath({ kind: "battle", id: newest.id }) : null;
}

export const battlesFeature: Feature = {
  id: "battles",
  label: "Battles",
  Nav: BattleNav,
  Main: BattlesMain,
  afterImport,
};
