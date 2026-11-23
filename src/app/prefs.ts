import { useCallback, useMemo, useState } from "react";

// GitHub Pages serves every project of a user from one origin, so keys need a prefix
// (the app's original name, kept so saved preferences survive the rename).
const PREFIX = "battle-debrief:";

/** A per-viewer UI preference (group mode, open tab). Falls back silently when storage is blocked. */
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

/** A per-viewer set of keys (folded groups). Falls back silently when storage is blocked. */
export function useStoredSet(key: string): [ReadonlySet<string>, (v: Iterable<string>) => void] {
  const [raw, setRaw] = useStoredState<string>(key, "[]");
  const value = useMemo(() => {
    try {
      const list: unknown = JSON.parse(raw);
      return new Set(Array.isArray(list) ? list.filter((k) => typeof k === "string") : []);
    } catch {
      return new Set<string>();
    }
  }, [raw]);
  const set = useCallback((v: Iterable<string>) => setRaw(JSON.stringify([...v])), [setRaw]);
  return [value, set];
}
