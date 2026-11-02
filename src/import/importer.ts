import { db } from "@/db/schema";
import {
  EXTRACT_VERSION,
  PENDING_PLAYTHROUGH,
  type SaveInfo,
  type StoreResult,
  storeExtract,
} from "@/db/store";
import type { SaveFile } from "@/fs/saves";
import type { SaveExtract } from "@/parse/save";
import type { ParseRequest, ParseResponse } from "./protocol";

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, (r: ParseResponse) => void>();

function parseInWorker(
  bytes: ArrayBuffer,
  playthroughId: string,
  saveName: string,
): Promise<SaveExtract> {
  if (!worker) {
    worker = new Worker(new URL("./parse.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<ParseResponse>) => {
      pending.get(e.data.id)?.(e.data);
      pending.delete(e.data.id);
    };
  }
  const id = nextId++;
  const request: ParseRequest = { id, bytes, playthroughId, saveName };
  return new Promise((resolve, reject) => {
    pending.set(id, (r) => (r.ok ? resolve(r.result) : reject(new Error(r.error))));
    worker?.postMessage(request, [bytes]);
  });
}

export interface ImportOutcome extends StoreResult {
  fileName: string;
  skipped: boolean;
}

/** Already imported, unchanged since, and read by this version: nothing new can be in it. */
export async function isImported(file: {
  playthroughId: string;
  fileName: string;
  lastModified: number;
}) {
  const row = await db.saves.get(`${file.playthroughId}/${file.fileName}`);
  return (
    row !== undefined &&
    row.lastModified === file.lastModified &&
    (row.extractVersion ?? 1) >= EXTRACT_VERSION
  );
}

export async function importBlob(blob: Blob, info: SaveInfo): Promise<ImportOutcome> {
  const extract = await parseInWorker(
    await blob.arrayBuffer(),
    info.playthroughId ?? PENDING_PLAYTHROUGH,
    info.fileName,
  );
  return { ...(await storeExtract(extract, info)), fileName: info.fileName, skipped: false };
}

export async function importSaveFile(save: SaveFile, force = false): Promise<ImportOutcome> {
  if (!force && (await isImported(save))) {
    const row = await db.saves.get(`${save.playthroughId}/${save.fileName}`);
    return {
      playthroughId: save.playthroughId,
      gameDate: row?.gameDate ?? "",
      planets: 0,
      newBattleIds: [],
      knownBattleIds: row?.battleIds ?? [],
      fileName: save.fileName,
      skipped: true,
    };
  }
  return importBlob(await save.handle.getFile(), save);
}
