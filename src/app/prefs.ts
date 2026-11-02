import { useCallback, useState } from "react";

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
