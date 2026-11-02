/**
 * One opened save, shared by every tool's extractor.
 *
 * The gamestate is 40-60 MB of text, so it's never parsed whole: top-level sections
 * are located once, a section's children are indexed on first use, and only the
 * entries an extractor asks for are parsed (and cached).
 */
import { unzipSync } from "fflate";
import {
  indexChildren,
  type PdxNode,
  parse,
  parseBlock,
  type Range,
  topLevelSections,
} from "./pdx";

/** Unzip a .sav (or accept a bare gamestate) into text. */
export function readSaveText(bytes: Uint8Array): string {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const raw = isZip ? unzipSync(bytes, { filter: (f) => f.name === "gamestate" }).gamestate : bytes;
  if (!raw) throw new Error("This .sav has no gamestate inside. Is it a Stellaris save?");
  return new TextDecoder("utf-8").decode(raw);
}

/** A lazily parsed `id={...}` table such as `fleet` or `colony`. */
export class Table {
  private readonly index: Map<string, Range>;
  private readonly cache = new Map<string, PdxNode | null>();

  constructor(
    private readonly text: string,
    range: Range | undefined,
  ) {
    this.index = range ? indexChildren(text, range) : new Map();
  }

  get(id: string | undefined): PdxNode | null {
    if (id === undefined) return null;
    let hit = this.cache.get(id);
    if (hit === undefined) {
      const r = this.index.get(id);
      hit = r ? parseBlock(this.text, r) : null;
      this.cache.set(id, hit);
    }
    return hit;
  }

  ids(): IterableIterator<string> {
    return this.index.keys();
  }

  entries(): IterableIterator<[string, Range]> {
    return this.index.entries();
  }
}

export interface SaveMeta {
  name: string;
  date: string;
  version: string;
}

export class Gamestate {
  private readonly sections: Map<string, Range[]>;
  private readonly tables = new Map<string, Table>();

  constructor(readonly text: string) {
    this.sections = topLevelSections(text);
  }

  /** Every occurrence of a top-level key (`message=` repeats). */
  ranges(key: string): Range[] {
    return this.sections.get(key) ?? [];
  }

  range(key: string): Range | undefined {
    return this.sections.get(key)?.[0];
  }

  /** A whole top-level section, parsed. Only for small ones (`player`, `war`). */
  node(key: string): PdxNode | undefined {
    const r = this.range(key);
    return r ? parse(this.text, r[0], r[1]).node(key) : undefined;
  }

  scalar(key: string): string {
    const r = this.range(key);
    return r ? (parse(this.text, r[0], r[1]).str(key) ?? "") : "";
  }

  /**
   * A section's children by id. `inner` names a wrapper block one level down,
   * as in `planets={ planet={ 7={…} } }`.
   */
  table(key: string, inner?: string): Table {
    const cacheKey = inner ? `${key}.${inner}` : key;
    let t = this.tables.get(cacheKey);
    if (!t) {
      let r = this.range(key);
      if (r && inner) r = indexChildren(this.text, r).get(inner);
      t = new Table(this.text, r);
      this.tables.set(cacheKey, t);
    }
    return t;
  }

  meta(): SaveMeta {
    return {
      name: this.scalar("name"),
      date: this.scalar("date"),
      version: this.scalar("version"),
    };
  }

  /** The human player's country id (the first entry of `player`). */
  playerCountry(): string | null {
    for (const p of this.node("player")?.nodes() ?? []) {
      const c = p.str("country");
      if (c !== undefined) return c;
    }
    return null;
  }
}
