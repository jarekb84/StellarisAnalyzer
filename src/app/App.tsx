// The shell: playthrough choice, importing, routing between tools, and Setup.
import { useLiveQuery } from "dexie-react-hooks";
import { type DragEvent, useCallback } from "react";
import { db } from "@/db/schema";
import { useSavesFolder } from "@/fs/useSavesFolder";
import { type ImportOutcome, importBlob } from "@/import/importer";
import { FEATURES } from "./features";
import { IconsProvider } from "./icons";
import { useStoredState } from "./prefs";
import { useRoute } from "./route";
import "./shell.css";
import { Setup } from "./Setup";
import { Sidebar } from "./Sidebar";

export function App() {
  const folder = useSavesFolder();
  // null = not loaded yet; undefined = still reading IndexedDB.
  const meta = useLiveQuery(async () => (await db.gamedata.get("meta")) ?? null);
  const gameReady = !!meta;
  const playthroughs = useLiveQuery(
    () => db.playthroughs.orderBy("lastImportAt").reverse().toArray(),
    [],
    [],
  );
  const [storedPt, setPt] = useStoredState<string>("playthrough", "");
  const playthroughId =
    playthroughs.find((p) => p.id === storedPt)?.id ?? playthroughs[0]?.id ?? "";
  const [rawRoute, go] = useRoute();
  const [collapsed, setCollapsed] = useStoredState<"yes" | "no">("sidebarCollapsed", "no");
  const feature = FEATURES.find((f) => f.id === rawRoute.feature);
  const route =
    feature || rawRoute.feature === "setup"
      ? rawRoute
      : { feature: (FEATURES[0] as (typeof FEATURES)[number]).id, path: "" };

  const onImported = useCallback(
    async (outcomes: ImportOutcome[]) => {
      const last = outcomes[outcomes.length - 1];
      if (!last) return;
      setPt(last.playthroughId);
      const open = FEATURES.find((f) => f.id === route.feature);
      const path = open?.afterImport ? await open.afterImport(outcomes) : null;
      if (open && path !== null) go({ feature: open.id, path });
    },
    [setPt, go, route.feature],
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

  const active = FEATURES.find((f) => f.id === route.feature);
  return (
    <IconsProvider>
      <div
        className={`layout ${collapsed === "yes" ? "collapsed" : ""}`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
      >
        {collapsed === "yes" ? (
          <button
            type="button"
            className="expand"
            title="Show the sidebar"
            aria-label="Show the sidebar"
            onClick={() => setCollapsed("no")}
          >
            »
          </button>
        ) : (
          <Sidebar
            features={FEATURES}
            playthroughs={playthroughs}
            playthroughId={playthroughId}
            setPlaythroughId={setPt}
            route={route}
            go={go}
            folder={folder}
            gameReady={gameReady}
            onImported={onImported}
            onCollapse={() => setCollapsed("yes")}
          />
        )}
        <main className="content">
          {meta === undefined ? null : meta === null || route.feature === "setup" || !active ? (
            <Setup folder={folder} />
          ) : (
            <active.Main
              playthroughId={playthroughId}
              path={route.path}
              go={(path) => go({ feature: active.id, path })}
            />
          )}
        </main>
      </div>
    </IconsProvider>
  );
}
