import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { FileSource } from "@/gamedata/source";

export const GAME_DIR =
  process.env.STELLARIS_GAME_DIR ?? "C:/Program Files (x86)/Steam/steamapps/common/Stellaris";
export const SAVE_DIR =
  process.env.STELLARIS_SAVE_DIR ??
  join(process.env.USERPROFILE ?? "", "Documents/Paradox Interactive/Stellaris/save games");

export function exists(path: string): boolean {
  try {
    statSync(path);
    return true;
  } catch {
    return false;
  }
}

/** The newest .sav under the save-games folder, and its playthrough folder. */
export function newestSave(): { path: string; folder: string } | null {
  if (!exists(SAVE_DIR)) return null;
  let best: { path: string; folder: string; mtime: number } | null = null;
  for (const folder of readdirSync(SAVE_DIR)) {
    const dir = join(SAVE_DIR, folder);
    if (!statSync(dir).isDirectory()) continue;
    for (const f of readdirSync(dir)) {
      const mtime = statSync(join(dir, f)).mtimeMs;
      if (f.endsWith(".sav") && (!best || mtime > best.mtime))
        best = { path: join(dir, f), folder, mtime };
    }
  }
  return best;
}

/** The install folder read straight from disk, for tests that run against a real game. */
export class NodeSource implements FileSource {
  constructor(private readonly root: string) {}

  async list(dir: string, recursive = false): Promise<string[]> {
    const base = join(this.root, dir);
    if (!exists(base)) return [];
    const out: string[] = [];
    for (const e of readdirSync(base, { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isFile()) out.push(rel);
      else if (recursive && e.isDirectory()) out.push(...(await this.list(rel, true)));
    }
    return out;
  }

  async read(path: string): Promise<Blob | null> {
    const full = join(this.root, path);
    return exists(full) ? new Blob([readFileSync(full)]) : null;
  }
}
