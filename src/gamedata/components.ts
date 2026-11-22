import { parse } from "@/parse/pdx";

export interface ComponentInfo {
  kind: string; // instant, missile, point_defence, … ("" for non-weapons)
  damageType: string; // from the weapon_type_* tag: kinetic, energy, explosive, …
  icon: string | null;
  /** The slot it fits: small, medium, large, extra_large, titanic, torpedo, point_defence, … */
  size?: string;
}

/** Collect `key -> ComponentInfo` from one common/component_templates/*.txt file. */
export function parseComponentTemplates(text: string, into: Map<string, ComponentInfo>): void {
  for (const [, block] of parse(text).items()) {
    if (typeof block === "string") continue;
    const key = block.str("key");
    if (!key) continue;
    const tags = block.node("tags")?.values() ?? [];
    const tag = tags.find(
      (t): t is string => typeof t === "string" && t.startsWith("weapon_type_"),
    );
    into.set(key, {
      kind: block.str("type") ?? "",
      damageType: tag ? tag.slice("weapon_type_".length) : "",
      icon: block.str("icon") ?? null,
      size: block.str("size") ?? "",
    });
  }
}
