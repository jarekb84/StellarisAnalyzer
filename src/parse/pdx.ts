/**
 * Reader for Paradox (Clausewitz) save and script text.
 *
 * Blocks become `PdxNode`s that keep entries in order, because the format allows
 * repeated keys (many `message=` at top level) and bare list values (`{ 6 4 }`).
 * A 40 MB gamestate is too big to parse whole on every import, so callers slice
 * out top-level sections and index their children, then parse only what they need.
 */

export type PdxValue = string | PdxNode;

export class PdxNode {
  readonly entries: [string | null, PdxValue][] = [];

  get(key: string): PdxValue | undefined {
    for (const [k, v] of this.entries) if (k === key) return v;
    return undefined;
  }

  node(key: string): PdxNode | undefined {
    const v = this.get(key);
    return v instanceof PdxNode ? v : undefined;
  }

  str(key: string): string | undefined {
    const v = this.get(key);
    return typeof v === "string" ? v : undefined;
  }

  num(key: string): number {
    const n = Number(this.str(key));
    return Number.isFinite(n) ? n : 0;
  }

  all(key: string): PdxValue[] {
    return this.entries.filter(([k]) => k === key).map(([, v]) => v);
  }

  /** Bare (keyless) values: `{ 6 4 }` or a list of `{ ... }` blocks. */
  values(): PdxValue[] {
    return this.entries.filter(([k]) => k === null).map(([, v]) => v);
  }

  nodes(): PdxNode[] {
    return this.values().filter((v): v is PdxNode => v instanceof PdxNode);
  }

  items(): [string, PdxValue][] {
    return this.entries.filter((e): e is [string, PdxValue] => e[0] !== null);
  }
}

const OPEN = 123; // {
const CLOSE = 125; // }
const EQ = 61; // =
const QUOTE = 34; // "
const HASH = 35; // #
const LT = 60; // <
const GT = 62; // >
const BANG = 33; // !
const QMARK = 63; // ?

const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === 13 || c === 0xfeff;
const isDelim = (c: number) =>
  isSpace(c) ||
  c === OPEN ||
  c === CLOSE ||
  c === EQ ||
  c === QUOTE ||
  c === HASH ||
  c === LT ||
  c === GT;

const SYM_OPEN = "\u0001{";
const SYM_CLOSE = "\u0001}";
const SYM_EQ = "\u0001=";

/** Tokens: plain strings for atoms, sentinel strings for `{` `}` and any comparison operator. */
function tokenize(text: string, start: number, end: number): string[] {
  const out: string[] = [];
  let i = start;
  while (i < end) {
    const c = text.charCodeAt(i);
    if (isSpace(c)) {
      i++;
    } else if (c === HASH) {
      while (i < end && text.charCodeAt(i) !== 10) i++;
    } else if (c === OPEN) {
      out.push(SYM_OPEN);
      i++;
    } else if (c === CLOSE) {
      out.push(SYM_CLOSE);
      i++;
    } else if (
      c === EQ ||
      c === LT ||
      c === GT ||
      ((c === BANG || c === QMARK) && text.charCodeAt(i + 1) === EQ)
    ) {
      // `=`, `==`, `<`, `>`, `<=`, `>=`, `!=`, `?=`: script comparisons read as assignments.
      i++;
      if (text.charCodeAt(i) === EQ) i++;
      out.push(SYM_EQ);
    } else if (c === QUOTE) {
      let j = i + 1;
      let escaped = false;
      while (j < end) {
        const d = text.charCodeAt(j);
        if (d === QUOTE && !escaped) break;
        escaped = d === 92 && !escaped;
        j++;
      }
      out.push(text.slice(i + 1, j));
      i = j + 1;
    } else {
      let j = i + 1;
      while (j < end && !isDelim(text.charCodeAt(j))) j++;
      out.push(text.slice(i, j));
      i = j;
    }
  }
  return out;
}

export function parse(text: string, start = 0, end = text.length): PdxNode {
  const tokens = tokenize(text, start, end);
  const n = tokens.length;
  let pos = 0;
  const stack: PdxNode[] = [new PdxNode()];
  const top = () => stack[stack.length - 1] as PdxNode;

  while (pos < n) {
    const t = tokens[pos++] as string;
    if (t === SYM_CLOSE) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    if (t === SYM_OPEN) {
      const child = new PdxNode();
      top().entries.push([null, child]);
      stack.push(child);
      continue;
    }
    if (t === SYM_EQ) continue; // stray operator
    if (tokens[pos] === SYM_EQ) {
      pos++;
      const v = tokens[pos++];
      if (v === SYM_OPEN) {
        const child = new PdxNode();
        top().entries.push([t, child]);
        stack.push(child);
      } else if (v !== undefined && v !== SYM_CLOSE) {
        top().entries.push([t, v]);
      } else if (v === SYM_CLOSE && stack.length > 1) {
        stack.pop();
      }
    } else {
      top().entries.push([null, t]);
    }
  }
  return stack[0] as PdxNode;
}

export type Range = readonly [start: number, end: number];

const TOP_KEY = /^([A-Za-z_][A-Za-z0-9_]*)=/gm;

/**
 * Locate top-level sections by their column-0 `key=` lines.
 * Returns every occurrence of each wanted key (`message=` repeats), or of every key.
 */
export function topLevelSections(text: string, wanted?: ReadonlySet<string>): Map<string, Range[]> {
  const starts: [number, string][] = [];
  for (const m of text.matchAll(TOP_KEY)) starts.push([m.index ?? 0, m[1] as string]);
  const out = new Map<string, Range[]>();
  for (let i = 0; i < starts.length; i++) {
    const [start, key] = starts[i] as [number, string];
    if (wanted && !wanted.has(key)) continue;
    const end = i + 1 < starts.length ? (starts[i + 1] as [number, string])[0] : text.length;
    const list = out.get(key) ?? [];
    list.push([start, end]);
    out.set(key, list);
  }
  return out;
}

/**
 * Index the direct children of the first `{ ... }` block inside `range`:
 * `id={ ... }` → the range of that child's braces. Children whose value is not a
 * block (`123=none`) are skipped. One linear scan, no allocation per character.
 */
export function indexChildren(text: string, range: Range): Map<string, Range> {
  const [start, end] = range;
  const out = new Map<string, Range>();
  let i = text.indexOf("{", start);
  if (i < 0 || i >= end) return out;
  i++;
  let depth = 1;
  let key: string | null = null;
  let afterEq = false;
  let childStart = -1;
  while (i < end && depth > 0) {
    const c = text.charCodeAt(i);
    if (c === QUOTE) {
      i++;
      while (i < end && text.charCodeAt(i) !== QUOTE) {
        if (text.charCodeAt(i) === 92) i++;
        i++;
      }
      i++;
      if (depth === 1) afterEq = false;
      continue;
    }
    if (c === OPEN) {
      if (depth === 1 && afterEq && key !== null) childStart = i;
      depth++;
      afterEq = false;
    } else if (c === CLOSE) {
      depth--;
      if (depth === 1 && childStart >= 0 && key !== null) {
        out.set(key, [childStart, i + 1]);
        childStart = -1;
        key = null;
      }
    } else if (depth === 1) {
      if (c === EQ) {
        afterEq = true;
      } else if (!isSpace(c)) {
        let j = i + 1;
        while (j < end && !isDelim(text.charCodeAt(j))) j++;
        if (!afterEq) key = text.slice(i, j);
        else key = null; // `id=none`: a scalar child, skip it
        afterEq = false;
        i = j;
        continue;
      }
    }
    i++;
  }
  return out;
}

/** Parse `range` (a `{ ... }` block) and return its contents as one node. */
export function parseBlock(text: string, range: Range): PdxNode {
  const [s, e] = range;
  // Strip the outer braces so the result is the block itself, not a wrapper.
  const open = text.indexOf("{", s);
  const close = text.lastIndexOf("}", e - 1);
  return open >= 0 && close > open ? parse(text, open + 1, close) : parse(text, s, e);
}
