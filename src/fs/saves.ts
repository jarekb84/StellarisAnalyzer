import { db } from "@/db/schema";

/**
 * Access to Documents\Paradox Interactive\Stellaris\save games through the File
 * System Access API (Chrome and Edge). The folder handle is kept in IndexedDB so
 * it survives reloads; the browser may ask to re-allow access on a new visit.
 */

const HANDLE_KEY = "savesDir";

export const folderAccessSupported =
  typeof window !== "undefined" && "showDirectoryPicker" in window;

export interface SaveFile {
  playthroughId: string;
  fileName: string;
  lastModified: number;
  size: number;
  handle: FileSystemFileHandle;
}

export async function pickSavesFolder(): Promise<FileSystemDirectoryHandle> {
  if (!window.showDirectoryPicker)
    throw new Error("This browser can't open folders. Use Chrome or Edge.");
  const handle = await window.showDirectoryPicker({
    id: "stellaris-saves",
    mode: "read",
    startIn: "documents",
  });
  await db.settings.put({ key: HANDLE_KEY, value: handle });
  return handle;
}

export async function storedSavesFolder(): Promise<FileSystemDirectoryHandle | null> {
  const row = await db.settings.get(HANDLE_KEY);
  return (row?.value as FileSystemDirectoryHandle | undefined) ?? null;
}

/** True when readable now; with `request`, asks the user (needs a click to be in progress). */
export async function hasAccess(
  handle: FileSystemDirectoryHandle,
  request = false,
): Promise<boolean> {
  if ((await handle.queryPermission({ mode: "read" })) === "granted") return true;
  if (!request) return false;
  return (await handle.requestPermission({ mode: "read" })) === "granted";
}

/**
 * Saves under `root`. `root` is normally "save games" (one subfolder per playthrough),
 * but picking a single playthrough folder works too.
 */
export async function listSaves(root: FileSystemDirectoryHandle): Promise<SaveFile[]> {
  const out: SaveFile[] = [];
  const addFile = async (handle: FileSystemFileHandle, playthroughId: string) => {
    if (!handle.name.endsWith(".sav")) return;
    const f = await handle.getFile();
    out.push({
      playthroughId,
      fileName: handle.name,
      lastModified: f.lastModified,
      size: f.size,
      handle,
    });
  };
  for await (const entry of root.values()) {
    if (entry.kind === "file") {
      await addFile(entry, root.name);
    } else {
      for await (const inner of entry.values())
        if (inner.kind === "file") await addFile(inner, entry.name);
    }
  }
  return out.sort((a, b) => b.lastModified - a.lastModified);
}
