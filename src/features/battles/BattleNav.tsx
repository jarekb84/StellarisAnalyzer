// Battles sidebar: group-by tabs and the tree of groups and battles.
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import type { FeatureProps } from "@/app/feature";
import { useStoredState } from "@/app/prefs";
import { db } from "@/db/schema";
import { lostIn } from "./analysis";
import { GROUP_MODES, type GroupMode, groupBattles } from "./grouping";
import { battlePath, parseBattlePath } from "./path";
import type { BattleRecord } from "./types";

export function useBattles(playthroughId: string): BattleRecord[] {
  return useLiveQuery(
    () => (playthroughId ? db.battles.where("playthroughId").equals(playthroughId).toArray() : []),
    [playthroughId],
    [],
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

export function BattleNav({ playthroughId, path, go }: FeatureProps) {
  const battles = useBattles(playthroughId);
  const [mode, setMode] = useStoredState<GroupMode>("groupMode", "species");
  const groups = useMemo(() => groupBattles(battles, mode), [battles, mode]);
  const view = parseBattlePath(path);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (key: string) => {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setCollapsed(next);
  };

  return (
    <>
      <div className="modes" role="tablist" aria-label="Group battles by">
        {GROUP_MODES.map(([m, label]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            className={mode === m ? "on" : ""}
            onClick={() => setMode(m)}
          >
            {label}
          </button>
        ))}
      </div>

      <nav className="tree">
        {groups.length === 0 && <p className="muted small pad">No battles yet.</p>}
        {groups.map((g) => {
          const isOpen = !collapsed.has(g.key);
          const groupSelected = view.kind === "group" && view.mode === mode && view.key === g.key;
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
                  onClick={() => go(battlePath({ kind: "group", mode, key: g.key }))}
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
                      selected={view.kind === "battle" && view.id === b.id}
                      onClick={() => go(battlePath({ kind: "battle", id: b.id }))}
                    />
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
    </>
  );
}
