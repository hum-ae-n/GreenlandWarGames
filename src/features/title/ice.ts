import { hash } from '../map/util';

/** A repeating sheet of broken ice plates, seen from straight above. */
export const TILE_W = 512;
export const TILE_H = 256;
const PLATE = 32;

export interface IceSheet {
  /** Distance to the nearest gap between plates, in steps of a quarter unit, up to 255. */
  gap: Uint8Array;
  /** One number for each plate, 0-31. */
  tone: Uint8Array;
}

let sheet: IceSheet | null = null;

const wrap = (v: number, n: number): number => ((v % n) + n) % n;

export const iceSheet = (): IceSheet => {
  if (sheet) return sheet;
  const cols = TILE_W / PLATE;
  const rows = TILE_H / PLATE;
  const px = new Float32Array(cols * rows);
  const py = new Float32Array(cols * rows);
  for (let i = 0; i < px.length; i++) {
    px[i] = 0.12 + hash(i, 3) * 0.76;
    py[i] = 0.12 + hash(i, 8) * 0.76;
  }
  const gap = new Uint8Array(TILE_W * TILE_H);
  const tone = new Uint8Array(TILE_W * TILE_H);
  for (let y = 0; y < TILE_H; y++) {
    const gy = y >> 5;
    for (let x = 0; x < TILE_W; x++) {
      const gx = x >> 5;
      let best = 1e9;
      let second = 1e9;
      let id = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const cell = wrap(gy + j, rows) * cols + wrap(gx + i, cols);
          const dx = (gx + i + px[cell]) * PLATE - x;
          const dy = (gy + j + py[cell]) * PLATE - y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < best) {
            second = best;
            best = d;
            id = cell;
          } else if (d < second) second = d;
        }
      }
      const o = y * TILE_W + x;
      // A little noise keeps the plates from having ruler-straight sides.
      gap[o] = Math.min(255, Math.max(0, (second - best) * 4 + (hash(x >> 1, y >> 1) - 0.5) * 5));
      tone[o] = Math.floor(hash(id, 21) * 32);
    }
  }
  return (sheet = { gap, tone });
};

const LUT = Float32Array.from({ length: 1024 }, (_, i) => hash(i, 77));

/** Smooth 0..1 noise along a line, cheap enough for every column of every frame. */
export const wave = (x: number): number => {
  const i = Math.floor(x);
  const f = x - i;
  const a = LUT[i & 1023];
  return a + (LUT[(i + 1) & 1023] - a) * f * f * (3 - 2 * f);
};

/** Threshold pattern that turns smooth colour into pixel-art bands. */
export const BAYER = Float32Array.from(
  [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], v => (v + 0.5) / 16 - 0.5,
);
