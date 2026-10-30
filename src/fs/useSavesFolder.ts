import { useCallback, useEffect, useState } from "react";
import { hasAccess, listSaves, pickSavesFolder, type SaveFile, storedSavesFolder } from "./saves";

export interface SavesFolder {
  handle: FileSystemDirectoryHandle | null;
  /** Readable without asking; false after a browser restart until the user re-allows it. */
  access: boolean;
  saves: SaveFile[];
  /** List the folder again, asking for access first if needed (call from a click). */
  refresh: () => Promise<SaveFile[]>;
  pick: () => Promise<SaveFile[]>;
}

export function useSavesFolder(): SavesFolder {
  const [handle, setHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [access, setAccess] = useState(false);
  const [saves, setSaves] = useState<SaveFile[]>([]);

  useEffect(() => {
    let live = true;
    (async () => {
      const h = await storedSavesFolder();
      if (!live || !h) return;
      setHandle(h);
      if (await hasAccess(h)) {
        setAccess(true);
        const list = await listSaves(h);
        if (live) setSaves(list);
      }
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!handle) return [];
    if (!(await hasAccess(handle, true))) {
      setAccess(false);
      throw new Error("Access to the save games folder was not allowed.");
    }
    setAccess(true);
    const list = await listSaves(handle);
    setSaves(list);
    return list;
  }, [handle]);

  const pick = useCallback(async () => {
    const h = await pickSavesFolder();
    setHandle(h);
    setAccess(true);
    const list = await listSaves(h);
    setSaves(list);
    return list;
  }, []);

  return { handle, access, saves, refresh, pick };
}
