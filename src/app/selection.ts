import { useCallback, useEffect, useState } from "react";
import type { GroupMode } from "@/report/grouping";

/** What the main pane shows. Kept in the URL hash so a reload lands on the same view. */
export type Selection =
  | { kind: "battle"; id: string }
  | { kind: "group"; mode: GroupMode; key: string }
  | { kind: "setup" }
  | { kind: "none" };

export function parseHash(hash: string): Selection {
  const h = hash.replace(/^#/, "");
  if (h === "setup") return { kind: "setup" };
  if (h.startsWith("battle=")) return { kind: "battle", id: decodeURIComponent(h.slice(7)) };
  if (h.startsWith("group=")) {
    const [mode, ...rest] = h.slice(6).split(":");
    return { kind: "group", mode: mode as GroupMode, key: decodeURIComponent(rest.join(":")) };
  }
  return { kind: "none" };
}

export function toHash(s: Selection): string {
  switch (s.kind) {
    case "battle":
      return `#battle=${encodeURIComponent(s.id)}`;
    case "group":
      return `#group=${s.mode}:${encodeURIComponent(s.key)}`;
    case "setup":
      return "#setup";
    case "none":
      return "#";
  }
}

export function useSelection(): [Selection, (s: Selection) => void] {
  const [sel, setSel] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onHash = () => setSel(parseHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const select = useCallback((s: Selection) => {
    window.location.hash = toHash(s);
    setSel(s);
  }, []);
  return [sel, select];
}

// GitHub Pages serves every project of a user from one origin, so keys need a prefix
// (the app's original name, kept so saved preferences survive the rename).
const PREFIX = "battle-debrief:";

/** A per-viewer UI preference (group mode, playthrough). Falls back silently when storage is blocked. */
export function useStoredState<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      return (localStorage.getItem(PREFIX + key) as T | null) ?? initial;
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (v: T) => {
      setValue(v);
      try {
        localStorage.setItem(PREFIX + key, v);
      } catch {
        // Preference only; nothing to recover.
      }
    },
    [key],
  );
  return [value, set];
}
