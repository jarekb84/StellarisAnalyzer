import type { SaveExtract } from "@/parse/save";

export interface ParseRequest {
  id: number;
  bytes: ArrayBuffer;
  playthroughId: string;
  saveName: string;
}

export type ParseResponse =
  | { id: number; ok: true; result: SaveExtract }
  | { id: number; ok: false; error: string };
