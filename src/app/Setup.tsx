import { useLiveQuery } from "dexie-react-hooks";
import { type DragEvent, useRef, useState } from "react";
import { clearHistory, exportBackup, importBackup } from "@/db/backup";
import { db } from "@/db/schema";
import { storeGameData } from "@/db/store";
import { folderAccessSupported } from "@/fs/saves";
import type { SavesFolder } from "@/fs/useSavesFolder";
import type { Rgba } from "@/gamedata/dds";
import { readGameData } from "@/gamedata/load";
import { EntrySource, FileListSource, type FileSource } from "@/gamedata/source";

function encodeIcon(image: Rgba): string {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
    0,
    0,
  );
  return canvas.toDataURL("image/png");
}

function GameDataCard() {
  const meta = useLiveQuery(() => db.gamedata.get("meta"));
  // Zones, job output and traits came later; data loaded before them needs the folder dropped again.
  const hasPlanetData = useLiveQuery(
    async () => {
      const row = await db.gamedata.get("planets");
      const traits = await db.gamedata.get("traits");
      const components = await db.gamedata.get("components");
      // Icon colours came with 1.3.0.
      const colours = await db.gamedata.get("colours");
      // Slot sizes came with 1.1.0.
      const sized =
        components?.id === "components" &&
        [...components.entries.values()].some((c) => c.size !== undefined);
      return (
        row?.id === "planets" &&
        !!row.data.zones &&
        !!row.data.categoryParents &&
        !!row.data.hiddenCategories &&
        !!traits &&
        sized &&
        !!colours
      );
    },
    [],
    true,
  );
  const [status, setStatus] = useState<{ busy: boolean; text: string; error?: boolean } | null>(
    null,
  );
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function load(source: FileSource) {
    setStatus({ busy: true, text: "Reading game files…" });
    try {
      const data = await readGameData(source, (text) => setStatus({ busy: true, text }));
      setStatus({ busy: true, text: "Saving…" });
      await storeGameData(data, encodeIcon);
      setStatus({
        busy: false,
        text: `Loaded ${data.version}: ${data.loc.size.toLocaleString()} names, ${data.icons.size} icons.`,
      });
    } catch (err) {
      setStatus({
        busy: false,
        text: err instanceof Error ? err.message : String(err),
        error: true,
      });
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setOver(false);
    const entry = e.dataTransfer.items[0]?.webkitGetAsEntry();
    if (entry?.isDirectory) void load(new EntrySource(entry as FileSystemDirectoryEntry));
    else
      setStatus({
        busy: false,
        text: "Drop the Stellaris folder itself, not a file.",
        error: true,
      });
  }

  const loaded = meta?.id === "meta" ? meta : null;
  return (
    <div className="card">
      <h3>1. Game data</h3>
      <p>
        Names, weapon stats and icons, and what each planet deposit does, come from your Stellaris
        install. Browsers won't let a website open folders under <code>C:\Program Files</code>, so{" "}
        <b>drag the Stellaris folder onto the box below</b> once (Steam → right-click Stellaris →
        Manage → Browse local files). Only localisation, weapon templates, deposits, jobs, zones,
        buildings and icons are read, and they stay in this browser. Repeat after a game update.
      </p>
      <div
        className={`dropzone ${over ? "over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
      >
        {status?.busy ? status.text : "Drop the Stellaris install folder here"}
        <div className="small muted">
          or{" "}
          <button
            type="button"
            className="link"
            onClick={() => input.current?.click()}
            disabled={status?.busy}
          >
            choose it
          </button>{" "}
          (slower: the browser lists all ~40,000 game files and asks to "upload" them; nothing
          leaves your PC)
        </div>
        <input
          ref={input}
          type="file"
          hidden
          // @ts-expect-error webkitdirectory is a non-standard attribute every Chromium and Firefox supports
          webkitdirectory=""
          onChange={(e) => e.target.files?.length && void load(new FileListSource(e.target.files))}
        />
      </div>
      {status && !status.busy && <p className={status.error ? "bad" : "good"}>{status.text}</p>}
      <p className="small muted">
        {loaded
          ? `Loaded: Stellaris ${loaded.version} · ${loaded.locKeys.toLocaleString()} names · ${loaded.components} components · ${loaded.icons} icons · ${new Date(loaded.loadedAt).toLocaleString()}`
          : "Not loaded yet. Importing saves is disabled until it is."}
      </p>
      {loaded && !hasPlanetData && (
        <p className="notice">
          Loaded by an older version: drop the folder again to add deposits, zones, job output,
          leader traits, weapon slot sizes, resource colours and the budget's categories, then click{" "}
          <b>All new</b> to re-read your saves.
        </p>
      )}
    </div>
  );
}

function SavesCard({ folder }: { folder: SavesFolder }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="card">
      <h3>2. Save games folder</h3>
      {folderAccessSupported ? (
        <>
          <p>
            Pick <code>Documents\Paradox Interactive\Stellaris\save games</code>. The app lists
            every playthrough's saves from there, so "Import latest" works without hunting for
            files. It only reads.
          </p>
          <button
            type="button"
            className="primary"
            onClick={() => folder.pick().catch((e) => setError(String(e?.message ?? e)))}
          >
            {folder.handle
              ? `Change folder (now: ${folder.handle.name})`
              : "Choose save games folder"}
          </button>
          {folder.handle && !folder.access && (
            <p className="small muted">
              The browser asks again after a restart; the first Import click re-allows it.
            </p>
          )}
        </>
      ) : (
        <p>
          This browser can't open folders (Chrome and Edge can). Use <b>Open a save file</b> in the
          sidebar, or drop a <code>.sav</code> onto the page.
        </p>
      )}
      {error && <p className="bad">{error}</p>}
    </div>
  );
}

function HistoryCard() {
  const count = useLiveQuery(() => db.battles.count()) ?? 0;
  const snapshots = useLiveQuery(() => db.planets.count()) ?? 0;
  const [msg, setMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  async function download() {
    const blob = new Blob([JSON.stringify(await exportBackup())], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `stellaris-analyzer-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="card">
      <h3>History</h3>
      <p>
        {count} battle(s) and {snapshots} planet snapshot(s), plus your planet plans, stored in this
        browser (IndexedDB). They stay after the game deletes the save, so the history outlives
        autosave rotation. Clearing site data for this page deletes them; keep a backup.
      </p>
      <div className="row">
        <button type="button" onClick={() => void download()}>
          Download backup
        </button>
        <button type="button" onClick={() => file.current?.click()}>
          Restore / merge a backup
        </button>
        <button
          type="button"
          className="danger"
          onClick={() => {
            if (
              window.confirm(
                `Delete all ${count} battles, ${snapshots} planet snapshots and your plans from this browser? This can't be undone.`,
              )
            ) {
              void clearHistory().then(() => setMsg("History cleared."));
            }
          }}
        >
          Clear history
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            const r = await importBackup(JSON.parse(await f.text()));
            setMsg(
              `Merged ${r.battles} battle(s), ${r.snapshots} planet snapshot(s), ${r.plans} plan(s).`,
            );
          } catch (err) {
            setMsg(err instanceof Error ? err.message : String(err));
          }
        }}
      />
      {msg && <p className="small">{msg}</p>}
    </div>
  );
}

export function Setup({ folder }: { folder: SavesFolder }) {
  return (
    <section className="setup">
      <h2>Setup</h2>
      <GameDataCard />
      <SavesCard folder={folder} />
      <div className="card">
        <h3>Tips</h3>
        <ul>
          <li>
            The game keeps a battle's combat stats for about <b>two in-game months</b>. Import any
            save made in that window; once imported, the battle is kept here for good.
          </li>
          <li>
            <b>Set autosaves to monthly</b> (game settings). "Power before" for a battle comes from
            the newest imported save dated before it, and "Import all new saves" picks up every
            autosave in one click.
          </li>
          <li>
            Which of your own fleets or ships fired each weapon isn't recorded by the game, and
            enemy loadouts are deliberately not shown: only their class names and hulls.
          </li>
        </ul>
      </div>
      <HistoryCard />
    </section>
  );
}
