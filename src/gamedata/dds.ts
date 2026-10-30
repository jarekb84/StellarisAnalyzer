export interface Rgba {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/**
 * Decode one frame of an uncompressed 32-bit DDS, which is what Stellaris uses
 * for nearly all weapon and UI icons. Compressed (DXT) textures return null and
 * show as a blank icon rather than pulling in a texture library.
 */
export function decodeDds(bytes: Uint8Array, frame = 1, frames = 1): Rgba | null {
  if (bytes.length < 128 || String.fromCharCode(...bytes.subarray(0, 4)) !== "DDS ") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const height = view.getUint32(12, true);
  const width = view.getUint32(16, true);
  const fourcc = view.getUint32(84, true);
  const bits = view.getUint32(88, true);
  if (fourcc !== 0 || bits !== 32) return null;
  const masks = [92, 96, 100, 104].map((o) => view.getUint32(o, true));
  const shifts = masks.map((m) => (m ? 31 - Math.clz32(m & -m) : -1));
  const frameW = Math.floor(width / Math.max(frames, 1));
  const x0 = frameW * (Math.max(frame, 1) - 1);
  if (128 + width * height * 4 > bytes.length) return null;
  const out = new Uint8ClampedArray(frameW * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < frameW; x++) {
      const px = view.getUint32(128 + (y * width + x0 + x) * 4, true);
      const o = (y * frameW + x) * 4;
      for (let c = 0; c < 4; c++) {
        const s = shifts[c] as number;
        out[o + c] = s < 0 ? 255 : (px >>> s) & 0xff;
      }
    }
  }
  return { width: frameW, height, data: out };
}
