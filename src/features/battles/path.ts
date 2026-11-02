import type { GroupMode } from "./grouping";

/** The battles tool's part of the URL: one battle, or every battle in a group. */
export type BattleView =
  | { kind: "battle"; id: string }
  | { kind: "group"; mode: GroupMode; key: string }
  | { kind: "none" };

export function parseBattlePath(path: string): BattleView {
  if (path.startsWith("battle=")) return { kind: "battle", id: decodeURIComponent(path.slice(7)) };
  if (path.startsWith("group=")) {
    const [mode, ...rest] = path.slice(6).split(":");
    return { kind: "group", mode: mode as GroupMode, key: decodeURIComponent(rest.join(":")) };
  }
  return { kind: "none" };
}

export function battlePath(v: BattleView): string {
  switch (v.kind) {
    case "battle":
      return `battle=${encodeURIComponent(v.id)}`;
    case "group":
      return `group=${v.mode}:${encodeURIComponent(v.key)}`;
    case "none":
      return "";
  }
}
