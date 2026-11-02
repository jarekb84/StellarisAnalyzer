import { useLiveQuery } from "dexie-react-hooks";
import { useRef, useState } from "react";
import { db } from "@/db/schema";
import type { BattleRecord, Playthrough } from "@/domain/types";
import type { SaveFile } from "@/fs/saves";
import type { SavesFolder } from "@/fs/useSavesFolder";
import { type ImportOutcome, importBlob, importSaveFile, isImported } from "@/import/importer";
import { lostIn } from "@/report/analysis";
import { type BattleGroup, GROUP_MODES, type GroupMode } from "@/report/grouping";
import type { Selection } from "./selection";

type Status = { tone: "busy" | "ok" | "err"; text: string } | null;

function summarize(o: ImportOutcome): string {
  if (o.skipped) return `${o.fileName} is already imported. Save again in-game, then import.`;
  const total = o.newBattleIds.length + o.knownBattleIds.length;
  if (!total)
    return `${o.fileName} (${o.gameDate}): no battles on record. Stats last ~2 game months.`;
  const known = o.knownBattleIds.length ? `, ${o.knownBattleIds.length} already known` : "";
  return `${o.fileName} (${o.gameDate}): ${o.newBattleIds.length} new battle(s)${known}.`;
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

function BattleItem({
  battle,
  selected,
  onClick,
}: {
  battle: BattleRecord;
  selected: boolean;
  onClick: () => void;
}) {
  const ol = battle.ours.reduce((n, f) => n + lostIn(f), 0);
  const tl = battle.theirs.reduce((n, f) => n + lostIn(f), 0);
  return (
    <li>
      <button type="button" className={`battle-item ${selected ? "on" : ""}`} onClick={onClick}>
        <span className="date">{battle.endDate}</span>
        <span className="sys">{battle.system}</span>
        <span className="loss" title="Ships lost: us / them">
          <span className={ol ? "bad" : "muted"}>{ol}</span>/
          <span className={tl ? "good" : "muted"}>{tl}</span>
        </span>
      </button>
    </li>
  );
}

export function Sidebar(props: {
  playthroughs: Playthrough[];
  playthroughId: string;
  setPlaythroughId: (id: string) => void;
  groups: BattleGroup[];
  mode: GroupMode;
  setMode: (m: GroupMode) => void;
  selection: Selection;
  select: (s: Selection) => void;
  folder: SavesFolder;
  gameReady: boolean;
  onImported: (o: ImportOutcome[]) => void;
}) {
  const { groups, mode, selection, select } = props;
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (key: string) => {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setCollapsed(next);
  };

  return (
    <aside className="sidebar">
      <div className="brand">
        <h1>Stellaris Analyzer</h1>
        <button
          type="button"
          className={`link small ${selection.kind === "setup" ? "on" : ""}`}
          onClick={() => select({ kind: "setup" })}
        >
          Setup
        </button>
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

      <div className="modes" role="tablist" aria-label="Group battles by">
        {GROUP_MODES.map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={mode === m ? "on" : ""}
            onClick={() => props.setMode(m)}
          >
            {label}
          </button>
        ))}
      </div>

      <nav className="tree">
        {groups.length === 0 && <p className="muted small pad">No battles yet.</p>}
        {groups.map((g) => {
          const isOpen = !collapsed.has(g.key);
          const groupSelected =
            selection.kind === "group" && selection.mode === mode && selection.key === g.key;
          return (
            <div key={g.key} className="group">
              <div className={`group-head ${groupSelected ? "on" : ""}`}>
                <button
                  type="button"
                  className="caret"
                  onClick={() => toggle(g.key)}
                  aria-label={isOpen ? "Collapse" : "Expand"}
                >
                  {isOpen ? "▾" : "▸"}
                </button>
                <button
                  type="button"
                  className="group-name"
                  onClick={() => select({ kind: "group", mode, key: g.key })}
                  title="Everything fought here, merged"
                >
                  <span>{g.label}</span>
                  <span className="muted small">{g.battles.length}</span>
                  {g.sub && <span className="muted small sub">{g.sub}</span>}
                </button>
              </div>
              {isOpen && (
                <ul>
                  {g.battles.map((b) => (
                    <BattleItem
                      key={b.id}
                      battle={b}
                      selected={selection.kind === "battle" && selection.id === b.id}
                      onClick={() => select({ kind: "battle", id: b.id })}
                    />
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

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
