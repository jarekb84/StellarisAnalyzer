export interface SpriteInfo {
  texture: string; // path relative to the game folder
  frames: number;
}

const SPRITE = /spriteType\s*=\s*\{([^{}]*)\}/gi;
const FIELD = /(\w+)\s*=\s*"?([^"\s}]+)"?/g;

/** Collect `GFX_name -> texture` from one interface/*.gfx file. */
export function parseSprites(text: string, into: Map<string, SpriteInfo>): void {
  for (const m of text.matchAll(SPRITE)) {
    const fields = new Map<string, string>();
    for (const f of (m[1] as string).matchAll(FIELD)) {
      fields.set((f[1] as string).toLowerCase(), f[2] as string);
    }
    const name = fields.get("name");
    const texture = fields.get("texturefile");
    if (name && texture) {
      into.set(name, { texture, frames: Number(fields.get("noofframes") ?? "1") || 1 });
    }
  }
}
