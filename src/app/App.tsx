import { useLiveQuery } from "dexie-react-hooks";
import { type DragEvent, type ReactNode, useCallback, useEffect, useMemo, useRef } from "react";
import { db } from "@/db/schema";
import { useSavesFolder } from "@/fs/useSavesFolder";
import { type ImportOutcome, importBlob } from "@/import/importer";
import { BattleReport } from "@/report/BattleReport";
import { GroupReport } from "@/report/GroupReport";
import { type GroupMode, groupBattles } from "@/report/grouping";
import { IconsContext } from "@/report/icons";
import { Setup } from "./Setup";
import { Sidebar } from "./Sidebar";
import { useSelection, useStoredState } from "./selection";

function Welcome({ hasFolder, version }: { hasFolder: boolean; version: string }) {
  return (
    <section className="setup">
      <h2>No battles yet</h2>
      <p className="good small">Game data loaded: Stellaris {version}.</p>
      <div className="card">
        <ol>
          <li>Fight a battle in Stellaris, then save (or wait for an autosave).</li>
          <li>
            {hasFolder ? (
              <>
                Click <b>Import latest save</b> in the sidebar. <b>All new</b> picks up every
                autosave you haven't imported.
              </>
            ) : (
              <>
                Choose your save games folder in <a href="#setup">Setup</a>, or use{" "}
                <b>Open a save file</b> in the sidebar, or drop a <code>.sav</code> anywhere on this
                page.
              </>
            )}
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

export function App() {
  const folder = useSavesFolder();
  // null = not loaded yet; undefined = still reading IndexedDB.
  const meta = useLiveQuery(async () => (await db.gamedata.get("meta")) ?? null);
  const gameReady = !!meta;
  const iconRows = useLiveQuery(() => db.icons.toArray(), [], []);
  const icons = useMemo(() => new Map(iconRows.map((r) => [r.sprite, r.dataUrl])), [iconRows]);
  const playthroughs = useLiveQuery(
    () => db.playthroughs.orderBy("lastImportAt").reverse().toArray(),
    [],
    [],
  );
  const [storedPt, setPt] = useStoredState<string>("playthrough", "");
  const playthroughId =
    playthroughs.find((p) => p.id === storedPt)?.id ?? playthroughs[0]?.id ?? "";
  const battles = useLiveQuery(
    () => (playthroughId ? db.battles.where("playthroughId").equals(playthroughId).toArray() : []),
    [playthroughId],
    [],
  );
  const [mode, setMode] = useStoredState<GroupMode>("groupMode", "species");
  const [selection, select] = useSelection();
  const content = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll to top whenever the view changes
  useEffect(() => {
    content.current?.scrollTo(0, 0);
  }, [selection]);
  const groups = useMemo(() => groupBattles(battles, mode), [battles, mode]);
  const selectedBattle = useLiveQuery(
    () => (selection.kind === "battle" ? db.battles.get(selection.id) : undefined),
    [selection],
  );

  const onImported = useCallback(
    async (outcomes: ImportOutcome[]) => {
      const last = outcomes[outcomes.length - 1];
      if (!last) return;
      // Land on the newest battle that wasn't known before, in whichever save it came from.
      const fresh = await db.battles.bulkGet(outcomes.flatMap((o) => o.newBattleIds));
      const newest = fresh
        .filter((b) => b !== undefined)
        .sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
      setPt(newest?.playthroughId ?? last.playthroughId);
      if (newest) select({ kind: "battle", id: newest.id });
    },
    [setPt, select],
  );

  // A .sav dropped anywhere is imported (the Setup drop zone handles the game folder itself).
  const onDrop = (e: DragEvent) => {
    const files = [...e.dataTransfer.files].filter((f) => f.name.endsWith(".sav"));
    e.preventDefault();
    if (!files.length || !gameReady) return;
    void (async () => {
      const outcomes: ImportOutcome[] = [];
      for (const f of files) {
        outcomes.push(
          await importBlob(f, {
            playthroughId: null,
            fileName: f.name,
            lastModified: f.lastModified,
            size: f.size,
          }),
        );
      }
      onImported(outcomes);
    })();
  };

  const mainView = (): ReactNode => {
    if (meta === undefined) return null;
    if (meta === null || selection.kind === "setup") return <Setup folder={folder} />;
    if (selection.kind === "battle" && selectedBattle) {
      return <BattleReport key={selectedBattle.id} battle={selectedBattle} />;
    }
    if (selection.kind === "group") {
      const g = groupBattles(battles, selection.mode).find((x) => x.key === selection.key);
      if (g)
        return <GroupReport group={g} onSelect={(b) => select({ kind: "battle", id: b.id })} />;
    }
    return battles.length ? (
      <p className="muted pad">Pick a battle, or a species to see every battle against it.</p>
    ) : (
      <Welcome hasFolder={!!folder.handle} version={meta.id === "meta" ? meta.version : "?"} />
    );
  };

  return (
    <IconsContext.Provider value={icons}>
      <div className="layout" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
        <Sidebar
          playthroughs={playthroughs}
          playthroughId={playthroughId}
          setPlaythroughId={setPt}
          groups={groups}
          mode={mode}
          setMode={setMode}
          selection={selection}
          select={select}
          folder={folder}
          gameReady={gameReady}
          onImported={onImported}
        />
        <main className="content" ref={content}>
          {mainView()}
        </main>
      </div>
    </IconsContext.Provider>
  );
}
