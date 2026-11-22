import { useLiveQuery } from "dexie-react-hooks";
import { useRef, useState } from "react";
import { db } from "@/db/schema";
import type { Playthrough } from "@/domain/types";
import type { SaveFile } from "@/fs/saves";
import type { SavesFolder } from "@/fs/useSavesFolder";
import { type ImportOutcome, importBlob, importSaveFile, isImported } from "@/import/importer";
import type { Feature } from "./feature";
import type { Route } from "./route";
import { APP_VERSION } from "./version";

type Status = { tone: "busy" | "ok" | "err"; text: string } | null;

function summarize(o: ImportOutcome): string {
  if (o.skipped) return `${o.fileName} is already imported. Save again in-game, then import.`;
  const parts = [`${o.planets} planet(s)`];
  const known = o.knownBattleIds.length;
  if (o.newBattleIds.length || known)
    parts.push(`${o.newBattleIds.length} new battle(s)${known ? `, ${known} already known` : ""}`);
  return `${o.fileName} (${o.gameDate}): ${parts.join(", ")}.`;
}

function summarizeMany(outcomes: ImportOutcome[]): string {
  if (outcomes.length === 1 && outcomes[0]) return summarize(outcomes[0]);
  const fresh = outcomes.reduce((n, o) => n + o.newBattleIds.length, 0);
  return `Imported ${outcomes.length} save(s): ${fresh} new battle(s).`;
}

function ImportPanel({
  folder,
  gameReady,
  onImported,
}: {
  folder: SavesFolder;
  gameReady: boolean;
  onImported: (outcomes: ImportOutcome[]) => void;
}) {
  const [status, setStatus] = useState<Status>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = status?.tone === "busy";

  async function run(task: () => Promise<void>) {
    try {
      await task();
    } catch (err) {
      setStatus({ tone: "err", text: err instanceof Error ? err.message : String(err) });
    }
  }

  const importLatest = () =>
    run(async () => {
      setStatus({ tone: "busy", text: "Reading save games folder…" });
      const newest = (await folder.refresh())[0];
      if (!newest) throw new Error("No .sav files in that folder.");
      setStatus({ tone: "busy", text: `Reading ${newest.fileName}…` });
      const out = await importSaveFile(newest);
      setStatus({ tone: "ok", text: summarize(out) });
      onImported([out]);
    });

  const importAll = () =>
    run(async () => {
      setStatus({ tone: "busy", text: "Reading save games folder…" });
      const todo: SaveFile[] = [];
      for (const s of await folder.refresh()) if (!(await isImported(s))) todo.push(s);
      todo.reverse(); // oldest first, so each battle's record comes from the save closest to it
      const outcomes: ImportOutcome[] = [];
      for (const [i, s] of todo.entries()) {
        setStatus({ tone: "busy", text: `Importing ${i + 1}/${todo.length}: ${s.fileName}…` });
        outcomes.push(await importSaveFile(s));
      }
      setStatus({
        tone: "ok",
        text: todo.length ? summarizeMany(outcomes) : "Every save is already imported.",
      });
      onImported(outcomes);
    });

  const importFiles = (files: File[]) =>
    run(async () => {
      const outcomes: ImportOutcome[] = [];
      for (const f of files) {
        setStatus({ tone: "busy", text: `Reading ${f.name}…` });
        outcomes.push(
          await importBlob(f, {
            playthroughId: null,
            fileName: f.name,
            lastModified: f.lastModified,
            size: f.size,
          }),
        );
      }
      setStatus({ tone: "ok", text: summarizeMany(outcomes) });
      onImported(outcomes);
    });

  return (
    <div className="import">
      {folder.handle ? (
        <div className="row">
          <button
            type="button"
            className="primary"
            disabled={!gameReady || busy}
            onClick={importLatest}
          >
            Import latest save
          </button>
          <button
            type="button"
            disabled={!gameReady || busy}
            onClick={importAll}
            title="Every save not imported yet, oldest first"
          >
            All new
          </button>
        </div>
      ) : null}
      <button
        type="button"
        className="link small"
        disabled={!gameReady || busy}
        onClick={() => fileInput.current?.click()}
      >
        Open a save file…
      </button>
      <input
        ref={fileInput}
        type="file"
        accept=".sav"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void importFiles([...e.target.files]); // copy: clearing the input empties the live FileList
          e.target.value = "";
        }}
      />
      {!gameReady && <div className="small muted">Load game data in Setup first.</div>}
      {status && <div className={`status ${status.tone}`}>{status.text}</div>}
    </div>
  );
}

function SavesList({
  folder,
  playthroughId,
  onImported,
  gameReady,
}: {
  folder: SavesFolder;
  playthroughId: string;
  onImported: (o: ImportOutcome[]) => void;
  gameReady: boolean;
}) {
  const [open, setOpen] = useState(false);
  const imported = useLiveQuery(
    () => db.saves.where("playthroughId").equals(playthroughId).toArray(),
    [playthroughId],
    [],
  );
  const byName = new Map(imported.map((s) => [s.fileName, s]));
  const saves = folder.saves.filter((s) => s.playthroughId === playthroughId);
  if (!folder.handle) return null;
  return (
    <div className="saves">
      <button type="button" className="group-head" onClick={() => setOpen(!open)}>
        <span className="caret">{open ? "▾" : "▸"}</span> Saves in this playthrough{" "}
        <span className="muted">({saves.length || "—"})</span>
      </button>
      {open && (
        <ul>
          {!folder.access && (
            <li className="muted small">Click Import to re-allow folder access.</li>
          )}
          {saves.map((s) => {
            const row = byName.get(s.fileName);
            const state = !row ? "new" : row.lastModified === s.lastModified ? "done" : "changed";
            return (
              <li key={s.fileName}>
                <button
                  type="button"
                  className="save"
                  disabled={!gameReady}
                  title={
                    state === "done"
                      ? `Imported: ${row?.battleIds.length ?? 0} battle(s)`
                      : "Click to import"
                  }
                  onClick={() =>
                    importSaveFile(s)
                      .then((o) => onImported([o]))
                      .catch((e) => window.alert(e instanceof Error ? e.message : String(e)))
                  }
                >
                  <span className={`dot ${state}`} />
                  <span className="name">{s.fileName.replace(/\.sav$/, "")}</span>
                  <span className="muted small">
                    {row?.gameDate ?? new Date(s.lastModified).toLocaleDateString()}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function Sidebar(props: {
  features: Feature[];
  playthroughs: Playthrough[];
  playthroughId: string;
  setPlaythroughId: (id: string) => void;
  route: Route;
  go: (r: Route) => void;
  folder: SavesFolder;
  gameReady: boolean;
  onImported: (o: ImportOutcome[]) => void;
  onCollapse: () => void;
}) {
  const { features, route, go } = props;
  const active = features.find((f) => f.id === route.feature);

  return (
    <aside className="sidebar">
      <div className="brand">
        <h1>
          Stellaris Analyzer{" "}
          <span className="version" title={`Version ${APP_VERSION}`}>
            {APP_VERSION}
          </span>
        </h1>
        <span className="row">
          <button
            type="button"
            className={`link small ${route.feature === "setup" ? "on" : ""}`}
            onClick={() => go({ feature: "setup", path: "" })}
          >
            Setup
          </button>
          <button
            type="button"
            className="link collapse"
            title="Hide the sidebar"
            aria-label="Hide the sidebar"
            onClick={props.onCollapse}
          >
            «
          </button>
        </span>
      </div>

      {props.playthroughs.length > 0 && (
        <select
          className="playthrough"
          value={props.playthroughId}
          onChange={(e) => props.setPlaythroughId(e.target.value)}
          aria-label="Playthrough"
        >
          {props.playthroughs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.loose ? "opened files" : p.id}
            </option>
          ))}
        </select>
      )}

      <ImportPanel
        folder={props.folder}
        gameReady={props.gameReady}
        onImported={props.onImported}
      />

      <div className="tools" role="tablist" aria-label="Tools">
        {features.map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={active?.id === f.id}
            className={active?.id === f.id ? "on" : ""}
            onClick={() => go({ feature: f.id, path: "" })}
          >
            {f.label}
          </button>
        ))}
      </div>

      {active?.Nav && (
        <active.Nav
          playthroughId={props.playthroughId}
          path={route.path}
          go={(path) => go({ feature: active.id, path })}
        />
      )}

      {props.playthroughId && (
        <SavesList
          folder={props.folder}
          playthroughId={props.playthroughId}
          onImported={props.onImported}
          gameReady={props.gameReady}
        />
      )}
    </aside>
  );
}
