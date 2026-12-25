import type { Season } from '../../types/game';
import { WORLD_X, WORLD_Y } from './geometry';
import { paintLandMask } from './land';
import { USUAL } from './looks';
import type { Look } from './looks';
import { clamp, hash, makeCanvas, rgb } from './util';
import type { Rgb } from './util';

/** World units per terrain pixel. The picture is scaled up unsmoothed for a crisp pixel-art look. */
export const CELL = 4;
const W = (WORLD_X * 2) / CELL;
const H = (WORLD_Y * 2) / CELL;

const SEA = 0;
const MAIN = 1;
const HIGH = 2;
const CAP = 3;

interface Fields {
  land: Uint8Array;
  /** Cells to the nearest coast, over land and sea alike. */
  coast: Float32Array;
  elev: Float32Array;
  /** Radius at which the ice edge reaches this cell. */
  ice: Float32Array;
  /** Tone of the ice plate, 0 on a crack. */
  plate: Uint8Array;
}

let fields: Fields | null = null;

const noise = (x: number, y: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

const readMask = (): Uint8Array => {
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.setTransform(1 / CELL, 0, 0, 1 / CELL, W / 2, H / 2);
  paintLandMask(ctx);
  const px = ctx.getImageData(0, 0, W, H).data;
  const land = new Uint8Array(W * H);
  for (let i = 0; i < land.length; i++) {
    const o = i * 4;
    if (px[o + 3] < 128) continue;
    land[i] = px[o] > 127 ? MAIN : px[o + 1] > 127 ? HIGH : CAP;
  }
  return land;
};

/** Two-pass distance to the nearest cell of the other kind. */
const coastDistance = (land: Uint8Array): Float32Array => {
  const d = new Float32Array(W * H).fill(999);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const here = land[i] > 0;
      if ((x > 0 && land[i - 1] > 0 !== here) || (x < W - 1 && land[i + 1] > 0 !== here)
        || (y > 0 && land[i - W] > 0 !== here) || (y < H - 1 && land[i + W] > 0 !== here)) d[i] = 0;
    }
  }
  for (let y = 1; y < H; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      d[i] = Math.min(d[i], d[i - 1] + 1, d[i - W] + 1, d[i - W - 1] + 1.41, d[i - W + 1] + 1.41);
    }
  }
  for (let y = H - 2; y >= 0; y--) {
    for (let x = W - 2; x > 0; x--) {
      const i = y * W + x;
      d[i] = Math.min(d[i], d[i + 1] + 1, d[i + W] + 1, d[i + W + 1] + 1.41, d[i + W - 1] + 1.41);
    }
  }
  return d;
};

/** Cracked-plate pattern: tone per plate, 0 along the gaps. */
const plateAt = (x: number, y: number): number => {
  const s = 15;
  const gx = Math.floor(x / s);
  const gy = Math.floor(y / s);
  let best = 1e9;
  let second = 1e9;
  let id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = gx + i;
      const cy = gy + j;
      const dx = (cx + 0.15 + hash(cx, cy) * 0.7) * s - x;
      const dy = (cy + 0.15 + hash(cx + 91, cy - 37) * 0.7) * s - y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < best) {
        second = best;
        best = dist;
        id = cx * 131 + cy;
      } else if (dist < second) second = dist;
    }
  }
  return second - best < 0.9 ? 0 : 1 + Math.floor(hash(id, 5) * 3);
};

const build = (): Fields => {
  const land = readMask();
  const coast = coastDistance(land);
  const n = W * H;
  const elev = new Float32Array(n);
  const ice = new Float32Array(n);
  const plate = new Uint8Array(n);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (land[i]) {
        const ridge = 1 - Math.abs(noise(x / 26 + 40, y / 26) * 2 - 1);
        const e = ridge * 0.55 + noise(x / 11, y / 11) * 0.28 + noise(x / 4, y / 4) * 0.17;
        elev[i] = e * clamp(0.35 + coast[i] / 22, 0, 1) + (land[i] === CAP ? clamp(coast[i] / 30, 0, 0.5) : 0);
        if (coast[i] > 40) continue;
      }
      const wx = (x - W / 2) * CELL;
      const wy = (y - H / 2) * CELL;
      const r = Math.sqrt(wx * wx + wy * wy);
      if (r > 900) {
        ice[i] = 9999;
        continue;
      }
      // Warm water from the Atlantic keeps the Norwegian side open; the Canadian side stays frozen longest.
      const warm = (wx * 0.75 - wy * 0.3) / (r + 1);
      ice[i] = r * (1 + warm * 0.3) + (noise(x / 15, y / 15) - 0.5) * 150 + (noise(x / 5, y / 5) - 0.5) * 55;
      if (ice[i] < 860) plate[i] = plateAt(x, y);
    }
  }
  return { land, coast, elev, ice, plate };
};

const getFields = (): Fields => (fields ??= build());

/** Ice edge radius in world units. */
export const iceRadius = (extent: number, season: Season): number =>
  (110 + 4.6 * clamp(extent, 0, 100)) * (season === 'winter' ? 1.16 : 0.82);

type Surface = 'land' | 'sea' | 'ice';

export const surfaceAt = (wx: number, wy: number, edge: number): Surface => {
  const f = getFields();
  const x = Math.floor((wx + WORLD_X) / CELL);
  const y = Math.floor((wy + WORLD_Y) / CELL);
  if (x < 0 || y < 0 || x >= W || y >= H) return 'land';
  const i = y * W + x;
  return f.land[i] ? 'land' : f.ice[i] < edge ? 'ice' : 'sea';
};

/** World units to the nearest coast. */
export const coastAt = (wx: number, wy: number): number => {
  const x = clamp(Math.floor((wx + WORLD_X) / CELL), 0, W - 1);
  const y = clamp(Math.floor((wy + WORLD_Y) / CELL), 0, H - 1);
  return getFields().coast[y * W + x] * CELL;
};

const cols = (...c: string[]): Rgb[] => c.map(rgb);

const PALETTES = {
  summer: {
    sea: cols('#0c3150', '#0f3c5e', '#13496c', '#19597b', '#226d8b'),
    foam: rgb('#7fbcc4'),
    low: cols('#34503c', '#41603f', '#566f44', '#6d7a4b', '#837d56'),
    rock: cols('#6f6b5e', '#857f70', '#9b9688'),
    snow: cols('#a9bfce', '#c6d7e1', '#e2ecf1'),
    ice: cols('#5c8aa6', '#6896b0', '#76a2ba'),
    crack: rgb('#356988'),
    rim: rgb('#a3cad9'),
  },
  winter: {
    sea: cols('#081a2f', '#0a2139', '#0d2a45', '#113452', '#173f60'),
    foam: rgb('#416e8b'),
    low: cols('#33485c', '#40586d', '#516b80', '#657f94', '#7a94a8'),
    rock: cols('#4b5c70', '#5d7086', '#74889d'),
    snow: cols('#7e97ad', '#97afc2', '#b3c8d7'),
    ice: cols('#446c89', '#4e7794', '#5a849f'),
    crack: rgb('#274d6a'),
    rim: rgb('#7ea6bc'),
  },
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);

const step = (ramp: Rgb[], v: number, dith: number): Rgb => {
  const s = clamp(v, 0, 0.9999) * (ramp.length - 1);
  const k = Math.floor(s);
  return ramp[Math.min(ramp.length - 1, s - k > dith ? k + 1 : k)];
};

/**
 * Paints the terrain picture for a season and ice edge, some rows at a time.
 * Call the returned function until it gives the finished picture.
 */
export const terrainPainter = (season: Season, edge: number, look: Look = USUAL): ((budgetMs: number) => HTMLCanvasElement | null) => {
  const f = getFields();
  const pal = PALETTES[season];
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const out = img.data;
  const winter = season === 'winter';

  /** The edge of the ice breaks up into loose plates before it gives way to open water. */
  const isPack = (i: number, dith: number): boolean => {
    const gap = edge - f.ice[i];
    return gap > 60 || (gap > 0 && f.plate[i] > 0 && f.plate[i] / 4 + dith * 0.2 < 0.35 + gap / 75);
  };

  const paintRow = (y: number): void => {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const dith = BAYER[(y & 3) * 4 + (x & 3)];
      const coast = f.coast[i];
      const wx = (x - W / 2) / (W / 2);
      const wy = (y - H / 2) / (H / 2);
      const r = Math.sqrt(wx * wx + wy * wy);
      let c: Rgb;
      let light = 1;
      const kind = f.land[i];
      if (look.cell) {
        const elev = f.elev[i];
        const up = i > W ? f.elev[i - W - 1] : elev;
        out.set(look.cell({ x, y, kind, coast, elev, up, pack: kind === SEA && isPack(i, dith), plate: f.plate[i], r, dith }, season), i * 4);
        out[i * 4 + 3] = 255;
        continue;
      }
      if (kind === SEA) {
        if (isPack(i, dith)) {
          c = f.plate[i] === 0 ? pal.crack : pal.ice[f.plate[i] - 1];
          if (f.plate[i] > 0 && y > 0 && f.plate[i - W] === 0) c = pal.rim;
        } else if (coast < 1) {
          c = pal.foam;
        } else {
          c = step(pal.sea, 0.92 - coast / 34 - (coast < 4 ? 0 : 0.06), dith);
        }
      } else {
        const e = f.elev[i];
        const speck = (hash(x, y) - 0.5) * 0.09;
        const up = i > W ? f.elev[i - W - 1] : e;
        light = clamp(1 + (e - up) * 2.4, 0.72, 1.3);
        const snowline = kind === CAP ? 0.3 : kind === HIGH ? 0.42 : winter ? 0.5 - (0.6 - r) * 0.5 : 0.7 + (r - 0.35) * 0.4;
        if (e + speck > snowline) c = step(pal.snow, (e - snowline) * 2.2 + 0.2, dith);
        else if (e > snowline - 0.12 && kind !== MAIN) c = step(pal.rock, (e - snowline + 0.12) * 7, dith);
        else if (e > 0.6) c = step(pal.rock, (e - 0.6) * 4, dith);
        else c = step(kind === MAIN ? pal.low : pal.rock, kind === MAIN ? 0.95 - (r - 0.28) * 1.3 + (e - 0.35) * 0.5 : e * 2, dith);
        if (coast < 1) light *= 0.72;
      }
      const shade = light * clamp((winter ? 1.12 : 1.16) - r * 0.68, 0.42, 1);
      const o = i * 4;
      out[o] = c[0] * shade;
      out[o + 1] = c[1] * shade;
      out[o + 2] = Math.min(255, c[2] * shade * 1.02);
      out[o + 3] = 255;
    }
  };
  let row = 0;
  return budgetMs => {
    const until = performance.now() + budgetMs;
    while (row < H) {
      paintRow(row++);
      if (row % 8 === 0 && performance.now() > until) return null;
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  };
};
