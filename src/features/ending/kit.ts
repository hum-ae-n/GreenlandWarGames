import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { clamp, hash, lerp, makeCanvas, mix, rgb } from '../map/util';
import { BAYER, wave } from '../title/ice';
import type { ShipColors } from '../title/ship';
import type { Painter } from '../title/stage';
import type { Art } from './types';

export type Ctx = CanvasRenderingContext2D;
/** Builds one shot for a picture of this size. t is the time since its cut, p its share, 1 and beyond once it is over. */
export type ShotMaker = (w: number, h: number) => (ctx: Ctx, t: number, p: number) => void;
export type SceneMaker = (art: Art) => ShotMaker[];
export type { Painter };

export const box = (ctx: Ctx, x: number, y: number, w: number, h: number, fill: string): void => {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

/** Draws at a whole multiple, so that close-ups keep square pixels. */
export const zoomed = (ctx: Ctx, n: number, x: number, y: number, draw: () => void): void => {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(n, n);
  draw();
  ctx.restore();
};

export type Stops = readonly (readonly [at: number, color: string])[];

const shade = (stops: Stops, v: number): [number, number, number] => {
  let i = 1;
  while (i < stops.length - 1 && stops[i][0] < v) i++;
  const [a, from] = stops[i - 1];
  const [b, to] = stops[i];
  const t = clamp((v - a) / Math.max(1e-6, b - a), 0, 1);
  const [p, q] = [rgb(from), rgb(to)];
  return [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)];
};

/** A wall, a sky or a sea in dithered bands, darker or lighter from top to bottom. */
export const backdrop = (w: number, h: number, stops: Stops, step = 9): HTMLCanvasElement => {
  const canvas = makeCanvas(w, h);
  const c = canvas.getContext('2d')!;
  const image = c.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    const col = shade(stops, y / Math.max(1, canvas.height - 1));
    for (let x = 0; x < canvas.width; x++) {
      const o = (y * canvas.width + x) * 4;
      const d = BAYER[(y & 3) * 4 + (x & 3)];
      for (let k = 0; k < 3; k++) image.data[o + k] = Math.round(col[k] / step + d) * step;
      image.data[o + 3] = 255;
    }
  }
  c.putImageData(image, 0, 0);
  return canvas;
};

interface RidgeLook {
  tall: number;
  seed: number;
  rock: string;
  snow: string;
  /** Lower in the middle, where the subject stands. */
  dip?: boolean;
  sharp?: number;
}

/** A line of hills whose feet stand on the bottom row. */
export const ridge = (w: number, look: RidgeLook): HTMLCanvasElement => {
  const canvas = makeCanvas(w, look.tall + 2);
  const c = canvas.getContext('2d')!;
  let last = 0;
  for (let x = 0; x < w; x++) {
    const side = look.dip ? 0.35 + 0.65 * Math.abs((x / w) * 2 - 1) : 1;
    const n = Math.abs(wave(x / 34 + look.seed) * 2 - 1) * 0.6 + wave(x / 12 + look.seed) * 0.28 + wave(x / 3 + look.seed) * 0.12;
    const high = Math.round(Math.min(1, Math.pow(n, look.sharp ?? 1) * 1.4) * look.tall * side);
    const lit = high < last;
    last = high;
    for (let i = 0; i < high + 2; i++) {
      const v = i / Math.max(1, high);
      const cap = v + hash(x >> 1, i >> 1) * 0.3 < 0.5;
      box(c, x, look.tall - high + i, 1, 1, cap ? mix(look.snow, look.rock, lit ? 0.1 + v * 0.5 : 0.45 + v * 0.35) : mix(look.rock, '#050a14', v * 0.35));
    }
  }
  return canvas;
};

/** What stands above the shore lies broken on the water below it. */
export const reflect = (ctx: Ctx, w: number, shore: number, h: number, t: number, strength = 0.34, step = 2): void => {
  const depth = h - shore;
  for (let k = 0; k < depth; k++) {
    ctx.globalAlpha = strength * (1 - k / depth);
    ctx.drawImage(ctx.canvas, 0, Math.max(0, shore - 2 - k * step), w, 1, Math.round(Math.sin(k * 0.8 + t * 2) * (1 + k * 0.06)), shore + k, w, 1);
  }
  ctx.globalAlpha = 1;
};

/** Ice on the water: as many plates as there is ice left. */
export const floes = (ctx: Ctx, w: number, shore: number, h: number, t: number, ice: number, tint = '#dcecf4'): void => {
  const n = Math.round((ice / 100) * (w / 9));
  for (let i = 0; i < n; i++) {
    const v = Math.pow(hash(i, 41), 0.8);
    const y = shore + 2 + Math.floor(v * (h - shore - 4));
    const size = 3 + Math.round(hash(i, 42) * 16 * (v + 0.25));
    const x = (((hash(i, 43) * (w + 40) - t * (0.6 + v * 3)) % (w + 40)) + w + 40) % (w + 40) - 20;
    box(ctx, x, y, size, 1, tint);
    box(ctx, x + 1, y - 1, Math.max(1, size - 3), 1, mix(tint, '#ffffff', 0.6));
    box(ctx, x + 1, y + 1, size - 1, 1, mix(tint, '#12304a', 0.65));
  }
};

/** Light around a lamp, in three coarse rings. */
export const halo = (ctx: Ctx, x: number, y: number, r: number, color: string, power: number): void => {
  if (power <= 0) return;
  ctx.fillStyle = color;
  for (const [size, a] of [[1, 0.1], [0.66, 0.13], [0.36, 0.2]] as const) {
    ctx.globalAlpha = a * power;
    const q = Math.max(1, Math.round(r * size));
    for (let dy = -q; dy <= q; dy++) {
      const half = Math.round(Math.sqrt(q * q - dy * dy));
      ctx.fillRect(Math.round(x) - half, Math.round(y) + dy, half * 2 + 1, 1);
    }
  }
  ctx.globalAlpha = 1;
};

/** A beam that widens as it goes. angle 0 points right, down is positive. */
export const beam = (ctx: Ctx, x: number, y: number, angle: number, reach: number, spread: number, color: string, power: number): void => {
  ctx.fillStyle = color;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (const [wide, a] of [[1, 0.5], [0.5, 0.5]] as const) {
    ctx.globalAlpha = power * a;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx * reach - dy * spread * wide, y + dy * reach + dx * spread * wide);
    ctx.lineTo(x + dx * reach + dy * spread * wide, y + dy * reach - dx * spread * wide);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

/** Covers the picture, for fades. */
export const veil = (ctx: Ctx, w: number, h: number, color: string, a: number): void => {
  if (a <= 0) return;
  ctx.globalAlpha = Math.min(1, a);
  box(ctx, 0, 0, w, h, color);
  ctx.globalAlpha = 1;
};

export const stars = (ctx: Ctx, w: number, h: number, t: number, count: number, power = 1): void => {
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = power * (0.25 + hash(i, 4) * 0.5) * (0.75 + 0.25 * Math.sin(t * 1.3 + i));
    box(ctx, hash(i, 1) * w, Math.pow(hash(i, 2), 1.4) * h, 1, 1, '#dcecff');
  }
  ctx.globalAlpha = 1;
};

// ---------------------------------------------------------------- flags

export const FLAG_W = 24;
export const FLAG_H = 14;
const flags = new Map<FactionId, HTMLCanvasElement>();

/** Small flags, drawn as coats of colour more than as heraldry. */
export const flagSprite = (f: FactionId): HTMLCanvasElement => {
  const hit = flags.get(f);
  if (hit) return hit;
  const canvas = makeCanvas(FLAG_W, FLAG_H);
  const c = canvas.getContext('2d')!;
  const cross = (field: string, wide: string, thin?: string): void => {
    box(c, 0, 0, FLAG_W, FLAG_H, field);
    box(c, 7, 0, 4, FLAG_H, wide);
    box(c, 0, 5, FLAG_W, 4, wide);
    if (!thin) return;
    box(c, 8, 0, 2, FLAG_H, thin);
    box(c, 0, 6, FLAG_W, 2, thin);
  };
  switch (f) {
    case 'usa':
      for (let y = 0; y < FLAG_H; y++) box(c, 0, y, FLAG_W, 1, y % 2 ? '#eef2f6' : '#c8393c');
      box(c, 0, 0, 11, 7, '#2c4a8c');
      for (let i = 0; i < 12; i++) box(c, 1 + (i % 4) * 3 - (Math.floor(i / 4) % 2), 1 + Math.floor(i / 4) * 2, 1, 1, '#ffffff');
      break;
    case 'russia':
      ['#eef2f6', '#2f56a8', '#d0403a'].forEach((fill, i) => box(c, 0, i * 5 - (i === 2 ? 1 : 0), FLAG_W, 5, fill));
      break;
    case 'china':
      box(c, 0, 0, FLAG_W, FLAG_H, '#d8322e');
      ['..#..', '..#..', '#####', '.###.', '.#.#.'].forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && box(c, 3 + x, 3 + y, 1, 1, '#ffd84a')));
      [[10, 2], [12, 4], [12, 7], [10, 9]].forEach(([x, y]) => box(c, x, y, 1, 1, '#ffd84a'));
      break;
    case 'eu':
      box(c, 0, 0, FLAG_W, FLAG_H, '#26449c');
      for (let i = 0; i < 12; i++) box(c, 11.5 + Math.cos((i * Math.PI) / 6) * 5, 6.5 + Math.sin((i * Math.PI) / 6) * 5, 1, 1, '#ffd84a');
      break;
    case 'norway': cross('#c8393c', '#eef2f6', '#2c4a8c'); break;
    case 'denmark': cross('#c8393c', '#eef2f6'); break;
    case 'canada':
      box(c, 0, 0, FLAG_W, FLAG_H, '#eef2f6');
      box(c, 0, 0, 6, FLAG_H, '#d0403a');
      box(c, 18, 0, 6, FLAG_H, '#d0403a');
      ['...#...', '.#.#.#.', '.#####.', '..###..', '...#...'].forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && box(c, 8 + x, 4 + y, 1, 1, '#d0403a')));
      break;
    default:
      box(c, 0, 0, FLAG_W, FLAG_H, mix(factionColor(f), '#101b2d', 0.35));
      box(c, 0, 0, FLAG_W, 2, factionColor(f));
      box(c, 0, FLAG_H - 2, FLAG_W, 2, factionColor(f));
      box(c, 10, 5, 4, 4, '#eef2f6');
  }
  flags.set(f, canvas);
  return canvas;
};

/** A flag in the wind, its hoist at x. wind 0 lets it hang. */
export const drawFlag = (ctx: Ctx, f: FactionId, x: number, y: number, t: number, scale = 1, wind = 1): void => {
  const sprite = flagSprite(f);
  for (let i = 0; i < FLAG_W; i++) {
    const v = i / FLAG_W;
    const dy = wind * Math.sin(t * 4.5 - i * 0.42) * (0.3 + v * 1.9);
    // Without wind it folds down along the pole.
    const fall = (1 - wind) * v * FLAG_H * 1.1;
    const at = Math.round(x + i * scale * (0.36 + 0.64 * wind));
    const top = Math.round(y + (dy + fall) * scale);
    ctx.drawImage(sprite, i, 0, 1, FLAG_H, at, top, scale, FLAG_H * scale);
    const lit = Math.cos(t * 4.5 - i * 0.42) * wind;
    if (Math.abs(lit) < 0.35) continue;
    ctx.globalAlpha = 0.16;
    box(ctx, at, top, scale, FLAG_H * scale, lit > 0 ? '#ffffff' : '#000814');
    ctx.globalAlpha = 1;
  }
};

export const pole = (ctx: Ctx, x: number, top: number, foot: number, wide = 1, color = '#c3d0db'): void => {
  box(ctx, x, top, wide, foot - top, color);
  box(ctx, x - wide, top - wide, wide * 3, wide, '#ffe2a0');
};

// ---------------------------------------------------------------- ships and people

/** The colours of a power's own ships. */
export const shipColors = (f: FactionId, dark = 0): ShipColors => {
  const c = factionColor(f);
  const dim = (color: string): string => mix(color, '#060b16', dark);
  return { hull: dim(mix('#141f33', c, 0.16)), stripe: dim('#e6edf3'), house: dim(mix(c, '#1a2338', 0.14)), bridge: dim('#e2e8ee') };
};

/** A ship in the distance, 34 wide, its bow to the right or the left. */
export const farShip = (ctx: Ctx, x: number, y: number, color: string, look: { left?: boolean; tall?: number; dark?: number } = {}): void => {
  const { left = false, tall = 0, dark = 0 } = look;
  const at = (dx: number, dy: number, w: number, h: number, fill: string): void =>
    box(ctx, left ? x + 34 - dx - w : x + dx, y + dy, w, h, mix(fill, '#050a14', dark));
  at(2, -5, 30, 2, '#33455c');
  at(1, -3, 29, 1, '#22324a');
  at(2, -2, 27, 2, '#16243a');
  at(3, -4, 27, 1, color);
  at(8, -10 - tall, 9, 5 + tall, '#8394a8');
  at(9, -13 - tall, 6, 3, '#a9b9c8');
  at(11, -18 - tall, 1, 5, '#a9b9c8');
  at(20, -7, 5, 2, '#5d7086');
  at(25, -7, 4, 1, '#5d7086');
  at(9, -9, 1, 1, '#ffd58a');
  at(12, -9, 1, 1, '#ffd58a');
  at(15, -9, 1, 1, '#ffd58a');
};

interface Person {
  coat: string;
  hair?: string;
  /** Arms up, for people who are glad or cross. */
  arms?: boolean;
  size?: number;
  hood?: boolean;
}

/** Somebody about eleven pixels tall, feet at y. */
export const person = (ctx: Ctx, x: number, y: number, { coat, hair = '#2a2230', arms = false, size = 1, hood = false }: Person): void => {
  const at = (dx: number, dy: number, w: number, h: number, fill: string): void => box(ctx, x + dx * size, y + dy * size, w * size, h * size, fill);
  at(0, -3, 1, 3, '#101622');
  at(2, -3, 1, 3, '#101622');
  at(-1, -8, 5, 5, coat);
  at(-1, -8, 1, 5, mix(coat, '#050a14', 0.35));
  at(0, -11, 3, 3, hood ? coat : '#e3b796');
  at(0, -11, 3, 1, hood ? mix(coat, '#ffffff', 0.4) : hair);
  if (hood) at(1, -10, 2, 2, '#c99f82');
  if (arms) {
    at(-2, -11, 1, 4, coat);
    at(4, -11, 1, 4, coat);
  }
};

export const COATS = ['#3b4d6b', '#6b3f4a', '#3f6b57', '#7a6236', '#55447a', '#8a4a35', '#2f5d78', '#4a4f5c'];

// ---------------------------------------------------------------- what was built

/** One small landmark for each grand project, standing on the shore line. */
export const landmarks = (ctx: Ctx, t: number, from: number, to: number, y: number, ids: readonly string[], color: string, dark = 0): void => {
  const dim = (fill: string): string => mix(fill, '#060b16', dark);
  ids.forEach((id, i) => {
    const x = Math.round(lerp(from, to, (i + 0.5) / ids.length));
    const blink = (t + i * 0.7) % 2 < 0.4;
    switch (id) {
      case 'polar_cable':
        box(ctx, x - 1, y - 14, 3, 14, dim('#7d8ea2'));
        box(ctx, x - 5, y - 13, 11, 1, dim('#a9b9c8'));
        box(ctx, x - 3, y - 10, 7, 1, dim('#a9b9c8'));
        if (blink) box(ctx, x, y - 16, 1, 1, '#ff6b61');
        break;
      case 'floating_port':
        box(ctx, x - 14, y - 2, 28, 3, dim('#6b7e92'));
        [-10, 0, 9].forEach(dx => { box(ctx, x + dx, y - 15, 1, 13, dim('#e8a04a')); box(ctx, x + dx - 4, y - 15, 11, 1, dim('#e8a04a')); });
        break;
      case 'icebreaker_flagship':
        farShip(ctx, x - 17, y + 1, color, { tall: 5, dark });
        break;
      case 'research_city':
        for (let r = 0; r < 9; r++) box(ctx, x - Math.sqrt(81 - r * r) , y - r, Math.sqrt(81 - r * r) * 2, 1, dim(r > 6 ? '#e8f4fb' : '#9fc4d8'));
        for (let k = 0; k < 5; k++) box(ctx, x - 7 + k * 3, y - 3, 1, 1, '#ffd58a');
        break;
      case 'sensor_net':
        [-8, 0, 8].forEach((dx, k) => { box(ctx, x + dx, y - 4, 1, 4, dim('#a9b9c8')); if ((t + k * 0.5) % 1.5 < 0.4) box(ctx, x + dx, y - 5, 1, 1, '#6cf0c0'); });
        break;
      case 'seed_archive':
        box(ctx, x - 3, y - 13, 6, 13, dim('#54677c'));
        box(ctx, x - 2, y - 12, 4, 5, '#8fe8e0');
        box(ctx, x - 1, y - 5, 2, 5, '#ffd58a');
        break;
      case 'rescue_command': {
        const fly = Math.round(Math.sin(t * 0.8) * 2);
        box(ctx, x - 5, y - 24 + fly, 8, 4, '#e2622f');
        box(ctx, x + 3, y - 23 + fly, 6, 1, '#e2622f');
        box(ctx, x - 7 + (Math.floor(t * 12) % 2) * 2, y - 26 + fly, 11, 1, '#c3d0db');
        box(ctx, x - 6, y - 4, 12, 4, dim('#6b7e92'));
        break;
      }
    }
  });
};
