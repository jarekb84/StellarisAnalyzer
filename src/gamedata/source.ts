/**
 * Read-only view of the Stellaris install folder.
 *
 * Browsers refuse to hand a site a File System Access handle to anything under
 * C:\Program Files, which is where Steam installs Stellaris. Dropping the folder
 * onto the page (legacy entries API) or picking it with <input webkitdirectory>
 * is not blocked, so both are supported. Lookups are case-insensitive because
 * the game's own file references don't always match the casing on disk.
 */
export interface FileSource {
  /** Files directly inside `dir` (or anywhere below it when `recursive`), as relative paths. */
  list(dir: string, recursive?: boolean): Promise<string[]>;
  read(path: string): Promise<Blob | null>;
}

const norm = (p: string) =>
  p
    .replaceAll("\\", "/")
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();

/** From `<input type="file" webkitdirectory>`: paths start with the picked folder's name. */
export class FileListSource implements FileSource {
  private readonly files = new Map<string, File>();
  private readonly display = new Map<string, string>();

  constructor(files: Iterable<File>) {
    for (const f of files) {
      const rel = f.webkitRelativePath.split("/").slice(1).join("/");
      this.files.set(norm(rel), f);
      this.display.set(norm(rel), rel);
    }
  }

  async list(dir: string, recursive = false): Promise<string[]> {
    const prefix = `${norm(dir)}/`;
    const out: string[] = [];
    for (const [key, rel] of this.display) {
      if (!key.startsWith(prefix)) continue;
      if (recursive || !key.slice(prefix.length).includes("/")) out.push(rel);
    }
    return out;
  }

  async read(path: string): Promise<Blob | null> {
    return this.files.get(norm(path)) ?? null;
  }
}

/** From a drag-and-drop of the folder (`DataTransferItem.webkitGetAsEntry()`). */
export class EntrySource implements FileSource {
  private readonly dirs = new Map<string, Promise<Map<string, FileSystemEntry>>>();

  constructor(private readonly root: FileSystemDirectoryEntry) {}

  private children(
    dir: FileSystemDirectoryEntry,
    key: string,
  ): Promise<Map<string, FileSystemEntry>> {
    let cached = this.dirs.get(key);
    if (!cached) {
      cached = new Promise((resolve, reject) => {
        const reader = dir.createReader();
        const map = new Map<string, FileSystemEntry>();
        const next = () =>
          reader.readEntries((batch) => {
            if (!batch.length) return resolve(map);
            for (const e of batch) map.set(e.name.toLowerCase(), e);
            next();
          }, reject);
        next();
      });
      this.dirs.set(key, cached);
    }
    return cached;
  }

  private async entry(path: string): Promise<FileSystemEntry | null> {
    let current: FileSystemEntry = this.root;
    let key = "";
    for (const part of norm(path).split("/").filter(Boolean)) {
      if (!current.isDirectory) return null;
      const kids = await this.children(current as FileSystemDirectoryEntry, key);
      const next = kids.get(part);
      if (!next) return null;
      current = next;
      key = key ? `${key}/${part}` : part;
    }
    return current;
  }

  async list(dir: string, recursive = false): Promise<string[]> {
    const start = await this.entry(dir);
    if (!start?.isDirectory) return [];
    const out: string[] = [];
    const walk = async (d: FileSystemDirectoryEntry, rel: string) => {
      const kids = await this.children(d, norm(rel));
      for (const e of kids.values()) {
        const path = `${rel}/${e.name}`;
        if (e.isFile) out.push(path);
        else if (recursive) await walk(e as FileSystemDirectoryEntry, path);
      }
    };
    await walk(start as FileSystemDirectoryEntry, norm(dir));
    return out;
  }

  async read(path: string): Promise<Blob | null> {
    const e = await this.entry(path);
    if (!e?.isFile) return null;
    return new Promise((resolve) => (e as FileSystemFileEntry).file(resolve, () => resolve(null)));
  }
}
