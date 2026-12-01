import type { PdxValue } from "@/parse/pdx";

export type Loc = ReadonlyMap<string, string>;

const LOC_LINE = /^\s*([\w.-]+):\d*\s*"(.*)"/gm;
const COLOR = /§[A-Za-z!]/g;
const ICON = /£[^£]*£/g;
const REF = /\$([\w.-]+)\$/g;
const HAS_REF = /\$[\w.-]+\$/;

export function parseLocFile(text: string, into: Map<string, string>): void {
  for (const m of text.matchAll(LOC_LINE)) into.set(m[1] as string, m[2] as string);
}

function clean(text: string, trim = true): string {
  const out = text.replace(COLOR, "").replace(ICON, "").replaceAll("\\n", " ");
  return trim ? out.trim() : out;
}

/** A key's text. `trim: false` keeps edge spaces, as in a name part ("High_" → "High "). */
export function localise(loc: Loc, key: string, depth = 0, trim = true): string {
  let text = loc.get(key);
  if (text === undefined) {
    // Leveled keys like trait_ruler_charismatic_2 share the base key's name.
    const base = key.replace(/_\d+$/, "");
    const baseText = base !== key ? loc.get(base) : undefined;
    if (baseText === undefined) return key;
    text = baseText;
  }
  if (depth < 3) text = text.replace(REF, (_, ref: string) => localise(loc, ref, depth + 1));
  return clean(text, trim);
}

/**
 * Render a save-file name block: `{ key=... literal=yes variables={ { key= value={...} } } }`.
 * A `part` (a variable filling a template) keeps its edge spaces: "High " + "Pithok".
 */
export function renderName(loc: Loc, value: PdxValue | undefined, part = false): string {
  if (value === undefined) return "?";
  if (typeof value === "string") return localise(loc, value, 0, !part);
  const key = value.str("key") ?? "";
  if (value.str("literal") === "yes") return key;
  const variables = new Map<string, string>();
  for (const entry of value.node("variables")?.nodes() ?? []) {
    const name = entry.str("key");
    if (name !== undefined) variables.set(name, renderName(loc, entry.get("value"), true));
  }
  // A key can be its own template: a species named `$affix$$base$` with affix "Ultra-".
  const template = loc.get(key) ?? (HAS_REF.test(key) ? key : undefined);
  if (key.startsWith("%") || template === undefined) {
    if (variables.size)
      return [...variables.values()]
        .map((v) => v.trim())
        .filter((v) => v && v !== "?")
        .join(" ");
    return localise(loc, key, 0, !part);
  }
  let text = template;
  for (const [name, v] of variables)
    text = text.replaceAll(`$${name}$`, v).replaceAll(`[${name}]`, v);
  text = text.replace(REF, (_, ref: string) => localise(loc, ref));
  return clean(text, !part) || "?";
}
