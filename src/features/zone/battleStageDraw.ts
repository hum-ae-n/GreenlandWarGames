import { TAU, clamp, easeInOut, easeOut, hash, lerp, makeCanvas, mix, rgba, span } from '../map/util';
import type { UnitType } from '../../game/military';
import { ART, ENTER_MS, FORT, SURPRISE_MS, isNaval, stageScene } from './battlePlan';
import type { Fighter, Pose, SceneInput, Shot } from './battlePlan';

/**
 * Draws the battle in chunky pixels. The scene is painted small, then blown up through a moving camera, so a push-in
 * costs nothing. Where everything stands comes from battlePlan.ts; here it only gets a face.
 */

export interface StageScene extends SceneInput {
  /** Varies the scenery from zone to zone. */
  seed: number;
  colors: { attacker: string; defender: string };
}

export interface StageOptions {
  shake: boolean;
  flashes: boolean;
  /** Where the result stamp stands, in pixels of the target. No number is written there. */
  keep?: Room | null;
}

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The height for a number whose baseline would be `py`: the same, or just under the stamp when the two would touch.
 * `half` is half the width of the number.
 */
export const clearOf = (keep: Room | null | undefined, px: number, py: number, size: number, half: number): number =>
  keep && px + half > keep.x && px - half < keep.x + keep.w && py + size * 0.3 > keep.y && py - size < keep.y + keep.h
    ? keep.y + keep.h + size * 1.15
    : py;

/** Where on the target canvas the picture goes, and how many of its pixels make one CSS pixel. */
export interface StageFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  dpr: number;
}

type Ctx = CanvasRenderingContext2D;

const INK = '#07111f';

// --- The artwork: units drawn from shapes at the size they are needed, then hardened into pixels ------------------

interface Pen {
  /** A filled shape, as a list of x and y. */
  p(color: string, ...points: number[]): void;
  r(color: string, x: number, y: number, w: number, h: number): void;
  c(color: string, x: number, y: number, radius: number): void;
}

interface Coat { base: string; light: string; dark: string; deep: string }

const coatOf = (color: string): Coat =>
  ({ base: mix(color, '#7d8b98', 0.12), light: mix(color, '#ffffff', 0.42), dark: mix(color, '#0a1424', 0.36), deep: mix(color, '#0a1424', 0.62) });

const G = { white: '#eef4f8', pale: '#c5d0da', mid: '#94a3b1', dim: '#66757f', dark: '#3c4954', glass: '#0d2034', shine: '#8fd6f2' };

const drawShip = (d: Pen, { base, light, dark, deep }: Coat): void => {
  // Mast and radar
  d.r(G.dim, 46, 0, 1.8, 11); d.r(G.dim, 41, 3.4, 12, 1.6); d.r(G.pale, 38.5, 6, 7, 2.6);
  // Hangar, funnel, bridge
  d.p(G.mid, 13, 28, 14, 19, 26, 19, 27, 28); d.r(G.pale, 14, 18.5, 12, 2);
  d.p(G.dim, 24, 26, 26, 12, 34, 12, 35, 26); d.r(dark, 26, 12, 8, 3.2); d.r(G.pale, 27, 17, 1.6, 8);
  d.p(G.mid, 33, 28, 35, 17, 60, 17, 64, 28); d.p(G.pale, 35, 17, 60, 17, 61.2, 20, 34.5, 20);
  d.p(G.pale, 40, 17, 42, 9, 56, 9, 59, 17); d.r(G.glass, 45, 11.6, 13, 3); d.r(G.shine, 46, 11.6, 4, 1.4);
  d.r(G.glass, 38, 22, 2, 2); d.r(G.glass, 43, 22, 2, 2); d.r(G.glass, 48, 22, 2, 2); d.r(G.glass, 53, 22, 2, 2);
  // Gun
  d.p(G.pale, 68, 28, 69.5, 20.5, 77, 20.5, 80, 28); d.p(G.mid, 68, 28, 68.6, 25, 79, 25, 80, 28); d.r(G.dark, 77, 22, 15, 2.4);
  // Hull
  d.p(base, 2, 27.5, 74, 27.5, 98, 22, 90, 43, 9, 43, 4, 36);
  d.p(light, 2, 27.5, 74, 27.5, 98, 22, 97, 25, 75, 30.5, 2.6, 30.5);
  d.p(dark, 4.6, 36, 93, 36, 90, 43, 9, 43); d.p('#8a3a33', 7.4, 40, 91.4, 40, 90, 43, 9, 43);
  d.p(deep, 2, 30.5, 8, 30.5, 11, 43, 9, 43, 4, 36);
  d.r(G.white, 80, 30, 2, 5); d.r(G.white, 84, 30, 2, 5);
};

const drawIcebreaker = (d: Pen, { base, light, dark }: Coat): void => {
  d.r(G.dim, 38, 0, 1.8, 7); d.r(G.dim, 33, 2, 12, 1.4);
  // The crane on the foredeck
  d.p('#d9a52a', 58, 29, 59.5, 11, 62.5, 11, 63, 29); d.p('#ffd24a', 59.5, 11, 79, 16, 79, 18.4, 59.5, 14.6); d.r(INK, 77.4, 18, 1, 5);
  // House, bridge, funnel
  d.p('#c2503a', 9, 29, 10.5, 13, 19, 13, 20.5, 29); d.r('#ff8d63', 10.5, 13, 8.5, 2.4); d.r(G.dark, 10.5, 16.8, 8.6, 2.6);
  d.r(G.white, 20, 14, 34, 15); d.r(G.pale, 20, 25, 34, 4); d.r(G.white, 26, 7, 24, 8); d.r('#d8573c', 25, 5, 26, 3);
  d.r(G.glass, 30, 9.4, 20, 3.2); d.r(G.shine, 31, 9.4, 5, 1.4);
  for (let i = 0; i < 6; i++) { d.r(G.glass, 23 + i * 5, 17, 2.4, 2.4); d.r(G.glass, 23 + i * 5, 21.6, 2.4, 2); }
  // Gun
  d.p(G.pale, 66, 28, 67, 21.6, 74, 21.6, 76, 28); d.r(G.dark, 73, 23, 12, 2.2);
  // Hull with the heavy rounded bow
  d.p(base, 2, 28.5, 68, 28.5, 95, 19, 92, 30, 80, 47, 9, 47, 4, 37);
  d.p(light, 2, 28.5, 68, 28.5, 95, 19, 94, 22, 69, 31.6, 2.6, 31.6);
  d.p(G.white, 4, 37, 87.6, 37, 85.4, 40, 5.6, 40); d.p(dark, 5.6, 40, 85.4, 40, 80, 47, 9, 47);
};

const drawSubmarine = (d: Pen, { base, light, dark, deep }: Coat): void => {
  d.r(G.dim, 47, 0, 1.8, 7); d.r(G.pale, 47, 0, 4, 1.8); d.r(G.dim, 52, 2, 1.4, 5);
  d.p(deep, 1, 21, 4, 9, 9, 9, 13, 20);
  d.p(dark, 2, 21, 9, 17.4, 80, 16.4, 92, 18.6, 97, 22.4, 92, 27.6, 78, 30, 12, 30, 4, 26);
  d.p(base, 2, 21, 9, 17.4, 80, 16.4, 92, 18.6, 97, 22.4, 94, 23.6, 6, 23.6);
  d.p(light, 9, 17.4, 80, 16.4, 91, 18.4, 89, 19.6, 80, 18.4, 8, 19.4);
  d.p(base, 39, 17.4, 41.5, 6, 57, 6, 61, 17.4); d.p(light, 41.5, 6, 57, 6, 57.8, 8.2, 41, 8.2); d.p(dark, 39, 17.4, 41.5, 6, 45, 6, 43.6, 17.4);
  d.r(G.dark, 35, 10.4, 9, 2.2); d.r(G.white, 49, 10, 2, 4); d.r(G.white, 53, 10, 2, 4);
  for (let i = 0; i < 5; i++) d.r(deep, 65 + i * 4.4, 18.6, 2.4, 1.2);
};

const drawJet = (d: Pen, { base, light, dark, deep }: Coat): void => {
  d.p(deep, 48, 13, 35, 4, 29, 4, 31, 13);
  d.p(base, 5, 15, 1, 1.5, 9.6, 1.5, 23, 12.6); d.p(light, 1, 1.5, 9.6, 1.5, 11.4, 3.4, 1.6, 3.4);
  d.r(G.dark, 2, 14, 7, 6);
  d.p(base, 6, 14.6, 22, 12, 56, 10.6, 71, 13, 83, 17.4, 70, 20.4, 28, 21.4, 7, 19.6);
  d.p(light, 6, 14.6, 22, 12, 56, 10.6, 71, 13, 80, 16.2, 56, 13.4, 22, 14.4, 7, 16);
  d.p(dark, 46, 17.6, 58, 16.4, 58, 20.4, 44, 21.2);
  d.p(G.glass, 53, 11, 60, 6.4, 67, 8, 72, 13); d.p(G.shine, 57, 9.4, 60, 7.4, 65, 8.6, 66, 10);
  d.p(dark, 53, 17.4, 26, 32.6, 14, 32.6, 26, 17.4); d.p(base, 51, 17.4, 24, 30.2, 17, 30.2, 27, 17.4);
  d.r(G.white, 21, 27.4, 18, 2.2); d.r('#ff6a4d', 37, 27.4, 3, 2.2); d.r(G.white, 34, 22.6, 17, 2);
  d.c(G.white, 34, 25, 1.8);
};

const drawTank = (d: Pen, { base, light, dark, deep }: Coat): void => {
  d.r(G.dim, 21, 0, 1.2, 12); d.p(base, 22, 0, 30, 2, 22, 5);
  d.r(G.dark, 45, 13, 30, 3); d.r(G.dim, 45, 13, 30, 1.2); d.r(G.dark, 71, 12, 6, 5);
  d.p(base, 16, 21, 21, 10.4, 43, 9.4, 52, 14, 52, 21); d.p(light, 21, 10.4, 43, 9.4, 47, 11.6, 20, 12.8); d.r(deep, 27, 7.4, 9, 3.2); d.r(dark, 40, 14, 6, 4);
  d.p('#18222c', 6, 27, 66, 27, 74, 30.4, 67, 38, 11, 38, 3, 32);
  for (let i = 0; i < 6; i++) { d.c(G.dim, 13 + i * 10.4, 32.6, 4); d.c('#18222c', 13 + i * 10.4, 32.6, 1.6); }
  d.p(base, 2, 27, 10, 19.6, 58, 19.6, 74, 25, 72, 29.6, 3, 29.6); d.p(light, 10, 19.6, 58, 19.6, 64, 21.8, 8, 21.8);
  for (let i = 0; i < 5; i++) d.r(dark, 9 + i * 11, 25, 8, 3.4);
  d.r('#ffe9a6', 69, 24.6, 2.6, 2);
};

const drawLauncher = (d: Pen, { base, light, dark }: Coat): void => {
  d.p(G.dark, 3, 34, 74, 34, 74, 40, 3, 40);
  // Two tubes at the slant, the noses showing
  d.p(dark, 3, 27, 44, 1.6, 48.6, 9, 9, 34); d.p(base, 3, 27, 44, 1.6, 46, 4.8, 5.6, 30); d.p(light, 3, 27, 44, 1.6, 44.7, 2.8, 4, 28.4);
  d.p(G.white, 44, 1.6, 51.4, 0, 48.6, 9); d.p('#ff6a4d', 48.4, 0.7, 53, 0, 49.8, 5.2);
  d.p(G.dim, 22, 34, 29, 20, 33, 22, 30, 34);
  d.p(base, 53, 38, 53, 17.6, 66, 17.6, 74, 27, 76, 38); d.p(light, 53, 17.6, 66, 17.6, 68, 20, 53, 20); d.p(G.glass, 60, 21, 66, 21, 71, 27.4, 60, 27.4); d.p(G.shine, 61, 21.8, 64, 21.8, 65.6, 24, 61, 24);
  d.r('#ffe9a6', 74, 31, 2.4, 2.6);
  [11, 24, 44, 64].forEach(x => { d.c('#18222c', x, 41.6, 6); d.c(G.mid, x, 41.6, 2.6); });
};

const UNIT_ART: Record<UnitType, (d: Pen, coat: Coat) => void> = {
  surface_fleet: drawShip, icebreaker_combat: drawIcebreaker, submarine: drawSubmarine, aircraft: drawJet,
  ground_forces: drawTank, missile_battery: drawLauncher,
};

const drawCraft = (d: Pen): void => {
  d.p('#5d6c78', 1, 7, 80, 7, 92, 0, 90, 13, 82, 20, 9, 20, 3, 14); d.p('#8b9aa6', 1, 7, 80, 7, 92, 0, 91.6, 3, 81, 10, 1.6, 10);
  for (let i = 0; i < 6; i++) d.r('#46535e', 9 + i * 12, 11, 7, 3);
};

const drawMerchant = (d: Pen): void => {
  const boxes = ['#c8553d', '#d9a52a', '#3f8f7a', '#4a7fb5', '#c8553d', '#8f6bb0'];
  boxes.forEach((color, i) => { d.r(color, 24 + i * 11, 14, 10, 7); d.r(mix(color, '#ffffff', 0.3), 24 + i * 11, 14, 10, 1.4); });
  boxes.slice(1, 5).forEach((color, i) => d.r(mix(color, '#0a1424', 0.15), 35 + i * 11, 7, 10, 7));
  d.r(G.white, 8, 4, 13, 18); d.r(G.glass, 10, 6.4, 11, 2.6); d.r('#c8553d', 10, 0, 5, 4);
  d.p('#a8632f', 2, 21, 90, 21, 102, 17, 96, 33, 8, 33); d.p('#d08a4c', 2, 21, 90, 21, 102, 17, 101, 19.6, 90, 23.6, 2.6, 23.6); d.p('#6f3a22', 6, 29, 97.4, 29, 96, 33, 8, 33);
};

const drawPost = (d: Pen, { base, light, dark }: Coat): void => {
  // Radar dome, huts, bunker
  d.r(G.dim, 66, 14, 1.6, 26); d.r(G.dim, 61, 18, 12, 1.4); d.r(G.dim, 63, 23, 8, 1.4);
  d.c(G.pale, 53, 30, 11); d.c(G.white, 50.6, 27, 6.4); d.r(G.mid, 42, 38, 22, 6);
  d.r(base, 62, 41, 26, 17); d.r(light, 62, 41, 26, 2.6); for (let i = 0; i < 5; i++) d.r(dark, 65 + i * 4.8, 45, 1.6, 12);
  d.p(G.dim, 2, 64, 10, 39, 62, 39, 71, 64); d.p(G.mid, 10, 39, 62, 39, 64.4, 45.6, 7.8, 45.6); d.p(G.white, 8, 36.4, 63, 36.4, 65, 41, 7.4, 41);
  d.r(G.glass, 15, 48, 12, 4.4); d.r(G.glass, 34, 48, 12, 4.4); d.r('#ffd98a', 17, 49, 5, 2.2); d.r('#ffd98a', 36, 49, 5, 2.2);
  d.r(G.dark, 51, 50, 8, 14);
  for (let i = 0; i < 9; i++) d.c(i % 2 ? '#8b8468' : '#a39a78', 4 + i * 6, 63.4, 3.6);
};

type Shade = 'whole' | 'lit' | 'burnt';

/** Sizes of the things that are not units. */
const PROPS = { craft: { w: 94, h: 22 }, merchant: { w: 104, h: 34 }, post: { w: 90, h: 68 } } as const;
type PropName = keyof typeof PROPS;

const PAD = 2;
const pictures = new Map<string, HTMLCanvasElement>();

/** The size a picture is made at, in steps, so that a unit moving off does not need a new one for each frame. */
const stepOf = (size: number): number => Math.max(0.25, Math.round(size * 16) / 16);

const pictureOf = (name: UnitType | PropName, color: string, size: number, shade: Shade = 'whole'): HTMLCanvasElement => {
  const k = stepOf(size);
  const key = `${name}|${color}|${k}|${shade}`;
  const kept = pictures.get(key);
  if (kept) return kept;
  if (pictures.size > 160) pictures.clear();
  const box = name in ART ? ART[name as UnitType] : PROPS[name as PropName];
  const canvas = makeCanvas(Math.ceil(box.w * k) + PAD * 2, Math.ceil(box.h * k) + PAD * 2);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(k, 0, 0, k, PAD, PAD);
  const pen: Pen = {
    p: (fill, ...at) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < at.length; i += 2) ctx.lineTo(at[i], at[i + 1]);
      ctx.fill();
    },
    r: (fill, x, y, w, h) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); },
    c: (fill, x, y, radius) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.fill(); },
  };
  const coat = coatOf(color);
  if (name === 'craft') drawCraft(pen);
  else if (name === 'merchant') drawMerchant(pen);
  else if (name === 'post') drawPost(pen, coat);
  else UNIT_ART[name](pen, coat);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  // Soft edges become hard ones, and a dark line runs round the outside.
  const { width, height } = canvas;
  const image = ctx.getImageData(0, 0, width, height);
  const { data } = image;
  const solid = new Uint8Array(width * height);
  for (let i = 0; i < solid.length; i++) solid[i] = data[i * 4 + 3] > 110 ? 1 : 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const near = !solid[i] && ((x > 0 && solid[i - 1]) || (x < width - 1 && solid[i + 1]) || (y > 0 && solid[i - width]) || (y < height - 1 && solid[i + width]));
      if (near) { data[i * 4] = 7; data[i * 4 + 1] = 17; data[i * 4 + 2] = 31; }
      data[i * 4 + 3] = solid[i] || near ? 255 : 0;
      if (solid[i] && shade === 'burnt') {
        const soot = 0.5 + hash(x >> 1, y >> 1) * 0.28;
        [26, 30, 36].forEach((tone, c) => { data[i * 4 + c] = lerp(data[i * 4 + c], tone, soot); });
      }
      if (solid[i] && shade === 'lit') [255, 250, 232].forEach((tone, c) => { data[i * 4 + c] = lerp(data[i * 4 + c], tone, 0.82); });
    }
  }
  ctx.putImageData(image, 0, 0);
  pictures.set(key, canvas);
  return canvas;
};

/** Round glows and puffs, made once: drawing a small picture is far cheaper than a path. */
const glows = new Map<string, HTMLCanvasElement>();

const glowOf = (color: string): HTMLCanvasElement => {
  const kept = glows.get(color);
  if (kept) return kept;
  const canvas = makeCanvas(64, 64);
  const ctx = canvas.getContext('2d')!;
  // Rings instead of a smooth fade, to stay in pixels.
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = rgba(color, 0.05 + i * 0.035);
    ctx.beginPath();
    ctx.arc(32, 32, 32 - i * 4.4, 0, TAU);
    ctx.fill();
  }
  glows.set(color, canvas);
  return canvas;
};

const glow = (ctx: Ctx, color: string, x: number, y: number, radius: number, alpha: number): void => {
  if (alpha <= 0 || radius <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glowOf(color), Math.round(x - radius), Math.round(y - radius), Math.max(1, Math.round(radius * 2)), Math.max(1, Math.round(radius * 2)));
  ctx.restore();
};

const rect = (ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void => {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
};

/** A round blob of pixels: three bars, which is all the eye needs at this size. */
const puff = (ctx: Ctx, color: string, x: number, y: number, radius: number): void => {
  const r = Math.max(1, Math.round(radius));
  const cut = Math.max(1, Math.round(r * 0.32));
  ctx.fillStyle = color;
  const left = Math.round(x) - r;
  const top = Math.round(y) - r;
  ctx.fillRect(left + cut, top, (r - cut) * 2, r * 2);
  ctx.fillRect(left, top + cut, r * 2, (r - cut) * 2);
};

// --- The place ----------------------------------------------------------------------------------------------------

interface Look { sky: string[]; far: string; near: string; snow: string; sea: [string, string]; crest: string; land: [string, string]; ice: [string, string]; face: string }

const LOOKS: Record<'summer' | 'winter', Look> = {
  summer: {
    sky: ['#2d5d8f', '#4a7fa9', '#7fa6b8', '#c9b795', '#f0bf86'], far: '#7f94a6', near: '#4f6a80', snow: '#f4f1e8',
    sea: ['#4d8ba0', '#123f5c'], crest: '#cfe9ee', land: ['#7d8163', '#5a5f4b'], ice: ['#dcebf0', '#a4c8d8'], face: '#5f9ab5',
  },
  winter: {
    sky: ['#050a1a', '#0a1630', '#122747', '#1f4163', '#3a6685'], far: '#274058', near: '#1a2f45', snow: '#a9c4d8',
    sea: ['#24506b', '#081a2f'], crest: '#93bdd2', land: ['#8ea9bf', '#647f98'], ice: ['#a3bfd3', '#6c90ac'], face: '#33607f',
  },
};

/** The edge of the solid ground against the water, ragged. */
const edgeAt = (s: StageScene, shore: number, x: number): number =>
  Math.round(shore + Math.sin(x / 17 + s.seed) * 2 + Math.sin(x / 6 + s.seed * 2) * 1.3);

const paintBackdrop = (s: StageScene, horizon: number, shore: number, islet: number | null): HTMLCanvasElement => {
  const canvas = makeCanvas(s.w, s.h);
  const ctx = canvas.getContext('2d')!;
  const look = LOOKS[s.terrain.season];
  const { ground } = s.terrain;
  const summer = s.terrain.season === 'summer';
  const { w, h, seed } = s;
  // Sky in flat bands with a checkered seam between them.
  const bands = 9;
  const skyAt = (t: number): string => {
    const at = t * (look.sky.length - 1);
    const i = Math.min(look.sky.length - 2, Math.floor(at));
    return mix(look.sky[i], look.sky[i + 1], at - i);
  };
  for (let i = 0; i < bands; i++) {
    const color = skyAt(i / (bands - 1));
    const y = Math.round((horizon * i) / bands);
    rect(ctx, color, 0, y, w, horizon / bands + 1);
    if (i > 0) for (let x = i % 2; x < w; x += 2) ctx.fillRect(x, y - 1, 1, 1);
  }
  if (summer) {
    // The sun that does not set, and long thin clouds.
    const sx = w * (0.4 + hash(seed, 2) * 0.2);
    glow(ctx, '#ffcf8a', sx, horizon * 0.78, h * 0.3, 0.9);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(sx, horizon * 0.8, h * 0.036, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 7; i++) {
      const y = horizon * (0.12 + hash(seed + 3, i) * 0.62);
      const wide = w * (0.08 + hash(seed + 4, i) * 0.2);
      const x = hash(seed + 5, i) * w - wide / 2;
      rect(ctx, 'rgba(255,240,220,0.42)', x, y, wide, 2);
      rect(ctx, 'rgba(255,240,220,0.28)', x + wide * 0.2, y - 2, wide * 0.5, 2);
    }
  } else {
    for (let i = 0; i < w / 4; i++) rect(ctx, i % 6 ? '#7f9cc0' : '#eaf4ff', hash(seed, i) * w, hash(seed + 1, i) * horizon * 0.72, 1, 1);
  }
  // Mountains where there is land about, icebergs where there is none.
  const tall = ground === 'coast' ? 1 : 0.42;
  for (let layer = 0; layer < 2; layer++) {
    const color = mix(layer === 0 ? look.far : look.near, skyAt(1), layer === 0 ? 0.35 : 0.08);
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const ridge = Math.abs(((u * (3.4 + layer * 2.2) + hash(seed, layer) * 5) % 1) * 2 - 1) * 0.62
        + Math.abs(((u * (9 + layer * 5) + hash(seed, layer + 4)) % 1) * 2 - 1) * 0.28 + hash(seed + layer, x >> 2) * 0.08;
      const high = Math.round(ridge * horizon * (layer === 0 ? 0.62 : 0.4) * tall);
      rect(ctx, color, x, horizon - high, 1, high);
      const cap = Math.round(high * (0.3 + hash(x >> 1, layer) * 0.14));
      rect(ctx, mix(look.snow, color, layer === 0 ? 0.45 : 0.18), x, horizon - high, 1, cap);
      // The side turned from the light
      if ((x >> 1) % 3 === 0) rect(ctx, mix(color, '#0a1424', 0.18), x, horizon - high + cap, 1, high - cap);
    }
  }
  // Water, darker towards the viewer.
  const steps = 12;
  for (let y = horizon; y < h; y++) {
    const t = Math.floor(((y - horizon) / (h - horizon)) * steps) / steps;
    rect(ctx, mix(look.sea[0], look.sea[1], Math.pow(t, 0.75)), 0, y, w, 1);
  }
  rect(ctx, mix(look.sky[4], '#ffffff', 0.25), 0, horizon, w, 1);
  if (summer) {
    for (let i = 0; i < 50; i++) {
      const y = horizon + 2 + Math.pow(hash(seed + 7, i), 1.6) * (h - horizon) * 0.8;
      const spread = 6 + (y - horizon) * 0.7;
      rect(ctx, 'rgba(255,214,150,0.4)', w * 0.5 + (hash(seed + 8, i) - 0.5) * spread * 2, y, 3 + (y - horizon) * 0.12, 1);
    }
  }
  if (ground === 'water' && islet === null) return canvas;

  // The ground behind the water: land or ice all the way across, or a rock on the right.
  const icy = ground === 'pack';
  const [topColor, lowColor] = icy ? look.ice : look.land;
  const from = islet ?? 0;
  for (let x = Math.floor(from); x < w; x++) {
    const rise = islet === null ? 1 : easeOut(clamp((x - from) / (w * 0.16), 0, 1));
    const edge = edgeAt(s, shore, x);
    const top = Math.round(lerp(edge - 2, horizon + (icy ? 1 : 0), rise)) + (icy ? 0 : Math.round(Math.sin(x / 13 + seed) * 2));
    for (let y = top; y < edge; y += 2) {
      const t = (y - horizon) / (shore - horizon);
      rect(ctx, mix(topColor, lowColor, Math.floor(clamp(t, 0, 1) * 5) / 5), x, y, 1, 2);
    }
    if (islet !== null) rect(ctx, look.snow, x, top, 1, 2);
    // The drop to the water, wet at its foot
    const face = icy ? 5 : 4;
    rect(ctx, icy ? mix(look.face, '#ffffff', hash(x >> 1, 5) * 0.3) : mix('#3a4148', lowColor, hash(x >> 1, 6) * 0.4), x, edge, 1, face);
    rect(ctx, mix(look.sea[1], '#000000', 0.2), x, edge + face, 1, 3);
    if (hash(x, 8) > 0.3) rect(ctx, look.crest, x, edge + face, 1, 1);
    if (icy) rect(ctx, look.snow, x, edge - 1, 1, 1);
  }
  const width = w - from;
  const deep = shore - horizon;
  if (icy) {
    // Pressure ridges and cracks
    for (let i = 0; i < w / 14; i++) {
      const y = horizon + 3 + hash(seed + 11, i) * (deep - 9);
      const x = hash(seed + 12, i) * w;
      const wide = 6 + (y - horizon) * 0.5;
      rect(ctx, look.face, x + 1, y + 1, wide, 2);
      rect(ctx, look.snow, x, y - 1, wide * 0.8, 2);
      rect(ctx, look.snow, x + wide * 0.25, y - 3, wide * 0.3, 2);
    }
    for (let i = 0; i < 9; i++) {
      let x = hash(seed + 13, i) * w;
      let y = horizon + 2 + hash(seed + 14, i) * deep * 0.4;
      while (y < shore - 1) {
        rect(ctx, look.face, x, y, 2 + hash(i, Math.round(y)) * 4, 1);
        x += (hash(i * 3, Math.round(y)) - 0.5) * 9;
        y += 1 + hash(i * 5, Math.round(x)) * 2;
      }
    }
  } else {
    // Snow patches, stones and low scrub
    for (let i = 0; i < width / 7; i++) {
      const y = horizon + 3 + hash(seed + 15, i) * (deep - 7);
      const x = from + width * (islet === null ? 0 : 0.2) + hash(seed + 16, i) * width;
      const wide = 5 + (y - horizon) * 0.45;
      const kind = hash(seed + 17, i);
      if (kind < (summer ? 0.45 : 0.75)) {
        rect(ctx, look.snow, x, y, wide, 2);
        rect(ctx, look.snow, x + 2, y - 1, wide * 0.6, 1);
      } else if (kind < 0.85) {
        rect(ctx, '#59636b', x, y - 2, wide * 0.4, 3);
        rect(ctx, '#8b969e', x, y - 2, wide * 0.4, 1);
      } else rect(ctx, summer ? '#a08a4e' : '#4e6880', x, y, wide * 0.7, 1);
    }
  }
  return canvas;
};

// --- Moving parts of the picture ------------------------------------------------------------------------------------

const FIRE = ['#fffbe0', '#ffe27a', '#ffb03c', '#f0662e', '#a83a26'];

const drawBlast = (ctx: Ctx, x: number, y: number, ms: number, power: number, seed: number, flashes: boolean): void => {
  if (ms < 0 || ms > 1300) return;
  const t = ms / 560;
  if (t < 1) {
    if (flashes) glow(ctx, '#ffb45a', x, y, 34 * power * (0.6 + easeOut(t) * 0.6), (1 - t) * 0.9);
    const count = Math.round(12 * power);
    for (let i = 0; i < count; i++) {
      const angle = hash(seed, i) * TAU;
      const far = (0.25 + hash(seed + 1, i) * 0.75) * 15 * power * easeOut(t);
      const size = (1 - t) * (2.6 + hash(seed + 2, i) * 3.4) * power;
      if (size < 0.6) continue;
      puff(ctx, FIRE[Math.min(4, Math.floor(t * 3.4 + (far / (15 * power)) * 1.8))], x + Math.cos(angle) * far, y + Math.sin(angle) * far * 0.8 - t * 5 * power, size);
    }
    // Sparks and splinters fly in arcs.
    for (let i = 0; i < 7 * power; i++) {
      const side = hash(seed + 5, i) * 2 - 1;
      const px = x + side * 34 * power * t;
      const py = y - (0.4 + hash(seed + 6, i)) * 30 * power * t + 38 * power * t * t;
      rect(ctx, i % 3 ? '#ffd24a' : INK, px, py, i % 3 ? 2 : 3, i % 3 ? 1 : 2);
    }
  }
  // The smoke outlives the fire.
  const late = span(ms, 160, 1300);
  if (late > 0 && late < 1) {
    ctx.globalAlpha = (1 - late) * 0.62;
    for (let i = 0; i < 5; i++) {
      puff(ctx, i % 2 ? '#2b343d' : '#59646e', x + (hash(seed + 8, i) - 0.5) * 18 * power + late * 9, y - late * (16 + i * 5) * power, (2.5 + late * 6) * power);
    }
    ctx.globalAlpha = 1;
  }
};

const drawSplash = (ctx: Ctx, x: number, y: number, t: number, power: number, seed: number, crest: string): void => {
  if (t <= 0 || t >= 1) return;
  const rise = Math.sin(t * Math.PI);
  ctx.globalAlpha = 1 - t * 0.5;
  for (let i = 0; i < 7; i++) {
    const off = (i - 3) * 1.9 * power;
    const high = rise * (24 - Math.abs(i - 3) * 5.6) * power * (0.8 + hash(seed, i) * 0.4);
    rect(ctx, i % 2 ? '#ffffff' : crest, x + off, y - high, 2 * power, high);
  }
  for (let i = 0; i < 8; i++) {
    const side = hash(seed + 1, i) * 2 - 1;
    rect(ctx, '#ffffff', x + side * 20 * power * t, y - rise * (10 + hash(seed + 2, i) * 18) * power, 2, 2);
  }
  rect(ctx, crest, x - 15 * power * t, y, 30 * power * t, 1);
  ctx.globalAlpha = 1;
};

const drawSmoke = (ctx: Ctx, x: number, y: number, ms: number, seed: number, power: number, burning: boolean): void => {
  if (burning) {
    for (let i = 0; i < 5; i++) {
      const lick = Math.abs(Math.sin(ms / (90 + i * 17) + seed + i));
      puff(ctx, FIRE[1 + (i % 3)], x + (i - 2) * 2.4 * power, y - lick * 4 * power, (1.6 + lick * 1.6) * power);
    }
  }
  for (let i = 0; i < 7; i++) {
    const t = (ms / 1900 + i / 7 + hash(seed, i) * 0.1) % 1;
    ctx.globalAlpha = Math.min(1, t * 6) * (1 - t) * 0.72;
    puff(ctx, i % 2 ? '#1f272f' : '#4d5862', x + Math.sin(t * 5 + i) * 2 + t * 16 * power, y - 3 - t * 42 * power, (1.8 + t * 6) * power);
  }
  ctx.globalAlpha = 1;
};

const drawFlag = (ctx: Ctx, x: number, y: number, k: number, color: string, raised: number, ms: number): void => {
  const pole = 46 * k;
  rect(ctx, INK, x - 1.5 * k, y - pole - 1, 4 * k, pole + 1);
  rect(ctx, '#dfe7ee', x - 0.5 * k, y - pole, 2 * k, pole);
  const wide = Math.round(29 * k);
  const high = Math.round(17 * k);
  const top = y - pole + (1 - raised) * (pole - high) + 1;
  for (let i = 0; i < wide; i++) {
    const wave = Math.sin(ms / 170 - i / (5 * k)) * (i / wide) * 2.6 * k;
    const px = Math.round(x + 2 * k + i);
    const py = Math.round(top + wave);
    ctx.fillStyle = INK;
    ctx.fillRect(px, py - 1, 1, high + 2);
    ctx.fillStyle = Math.cos(ms / 170 - i / (5 * k)) > 0.2 ? mix(color, '#ffffff', 0.22) : color;
    ctx.fillRect(px, py, 1, high);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(px, py + Math.round(high * 0.42), 1, Math.max(1, Math.round(high * 0.16)));
  }
};

export type Painter = (target: Ctx, ms: number, options: StageOptions, frame: StageFrame) => void;

/** Prepares everything that does not move, and returns the painter of one moment. */
export const createStage = (s: StageScene): Painter => {
  const { plan, operation, w, h } = s;
  const { shots, ends } = plan;
  const scene = stageScene(s);
  const { horizon, shore, islet, fort, shown, poseAt } = scene;
  const look = LOOKS[s.terrain.season];
  const winter = s.terrain.season === 'winter';
  const backdrop = paintBackdrop(s, horizon, shore, islet?.from ?? null);
  const buffer = makeCanvas(w, h);
  const ctx = buffer.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const k = Math.min(w / 415, h / 172);
  const chase = operation === 'intercept';
  const raids = plan.volleys.filter(v => v.side === 'attacker').map(v => v.at);
  const keys = new Map(shown.map(f => [f.key, f]));
  const hits = shots.filter(shot => shot.to);
  const lastHit = hits.length > 0 ? hits.reduce((a, b) => (b.land > a.land ? b : a)) : null;
  /** The sea runs past in a chase and comes to rest after it. */
  const drift = (ms: number): number => (chase ? Math.min(ms, plan.stamp) * 0.12 + Math.max(0, ms - plan.stamp) * 0.03 : 0);

  /** The middle of a unit's body. Units that are not shown fire from, and are hit at, the edge on their side. */
  const bodyOf = (key: string, ms: number): { x: number; y: number } => {
    if (key === FORT && fort) return { x: fort.x - 8 * fort.size, y: fort.y - 24 * fort.size };
    const unit = keys.get(key);
    if (!unit) return { x: key.startsWith('attacker') ? -10 : w + 10, y: lerp(shore, h, 0.3) };
    const pose = poseAt(unit, ms);
    const art = ART[unit.type];
    return { x: pose.x, y: pose.y - (unit.type === 'aircraft' ? 0 : (art.line * 0.42) * pose.size) };
  };

  // --- Units
  const wake = (pose: Pose, half: number, ms: number, speed: number, seed: number): void => {
    const dir = pose.flip ? 1 : -1;
    const { x, y } = pose;
    rect(ctx, 'rgba(4,14,26,0.35)', x - half, y + 1, half * 2, 3 * pose.size);
    for (let i = 0; i < 9; i++) {
      const u = (ms / 900 + i / 9) % 1;
      const px = x - half * 0.96 + ((i * 0.61) % 1) * half * 1.9;
      rect(ctx, '#ffffff', px + Math.sin(ms / 300 + i) * 1.5, y - 1 + (i % 2), (3 + hash(seed, i) * 7) * pose.size, 1);
      if (speed > 0.05) {
        ctx.globalAlpha = (1 - u) * speed;
        rect(ctx, look.crest, x + dir * half * (0.9 + u * 0.9), y + (i % 3) * 2 * pose.size, (9 - u * 5) * pose.size, 1);
        ctx.globalAlpha = 1;
      }
    }
    if (speed > 0.05) {
      // The bow throws up spray.
      for (let i = 0; i < 5; i++) {
        const u = (ms / 260 + i / 5) % 1;
        rect(ctx, '#ffffff', x - dir * half * (0.9 - u * 0.16), y - Math.sin(u * Math.PI) * 7 * pose.size * speed, 2, 2);
      }
    }
  };

  const drawHole = (pose: Pose, half: number, ms: number): void => {
    const deep = 14 * pose.size;
    rect(ctx, look.snow, pose.x - half * 1.1, pose.y - deep * 0.62, half * 2.2, deep * 1.5);
    rect(ctx, look.sea[1], pose.x - half * 1.06, pose.y - deep * 0.42, half * 2.12, deep * 1.1);
    rect(ctx, look.sea[0], pose.x - half * 0.8, pose.y + deep * 0.42, half * 1.3, 1);
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1;
      const px = pose.x + side * half * (0.94 + hash(i, 71) * 0.22) - 5 * pose.size;
      const py = pose.y + (hash(i, 72) - 0.4) * deep * 0.9 + Math.sin(ms / 420 + i) * 0.6;
      rect(ctx, look.face, px, py + 2, 11 * pose.size, 3 * pose.size);
      rect(ctx, look.snow, px, py, 11 * pose.size, 3 * pose.size);
    }
  };

  const drawUnit = (f: Fighter, ms: number, flashes: boolean): void => {
    const pose = poseAt(f, ms);
    const art = ART[f.type];
    const { size } = pose;
    const half = (art.w * size) / 2;
    if (pose.x < -half - 40 || pose.x > w + half + 40) return;
    const before = poseAt(f, ms - 60);
    const speed = clamp(Math.abs(pose.x - before.x) / (w * 0.012) + (chase && ms < plan.stamp ? 0.7 : 0), 0, 1);
    const seed = Math.round(pose.size * 97) + f.key.length + Number(f.key.slice(8)) * 13 + (f.side === 'attacker' ? 0 : 50);
    const color = s.colors[f.side];
    const face = pose.flip ? -1 : 1;
    const gone = f.loss?.destroyed ? ends.get(f.key) ?? plan.close : Infinity;

    const firing = shots.find(shot => shot.from === f.key && ms >= shot.at && ms < shot.at + 170);
    const recoil = firing && ms < gone ? -face * (1 - (ms - firing.at) / 170) * 3.4 * size : 0;
    // Each hit throws it back, the last one furthest.
    let knock = 0;
    let struck = false;
    shots.forEach(shot => {
      if (shot.to !== f.key || ms < shot.land || ms > shot.land + 280) return;
      knock += (shot.side === 'attacker' ? 1 : -1) * (shot.big ? 8 : 4) * size * (1 - easeOut((ms - shot.land) / 280));
      struck ||= ms < shot.land + 100;
    });
    const afloat = pose.surface === 'water' || pose.surface === 'craft' || pose.surface === 'hole';
    const bob = afloat ? Math.sin(ms / 460 + seed) * 1.4 * size : pose.surface === 'air' ? Math.sin(ms / 380 + seed) * 2.4 * size
      : speed > 0.1 ? Math.abs(Math.sin(ms / 55)) * size : 0;
    const x = pose.x + recoil + knock;
    const craft = pose.surface === 'craft';
    // On board the unit rides higher than the water.
    const y = pose.y + bob - (craft ? 7 * size : 0);
    const picture = pictureOf(f.type, color, size, struck ? 'lit' : ms > gone + 140 ? 'burnt' : 'whole');
    const scale = size / stepOf(size);

    if (pose.surface === 'hole') drawHole(pose, half, ms);
    if (pose.surface === 'air') {
      // Its shadow on whatever lies below, and the glow of its engine.
      rect(ctx, 'rgba(4,12,24,0.25)', x - half * 0.6, lerp(horizon, shore, 0.75), half * 1.2, 2);
      if (pose.down === 0) {
        const flame = 5 + Math.abs(Math.sin(ms / 34 + seed)) * 6 + speed * 6;
        const tail = x - face * half * 0.92;
        rect(ctx, '#ff9a3c', face > 0 ? tail - flame * size : tail, y - 1.6 * size, flame * size, 3.2 * size);
        rect(ctx, '#fff6cf', face > 0 ? tail - flame * 0.5 * size : tail, y - 0.8 * size, flame * 0.5 * size, 1.6 * size);
        if (speed > 0.2) rect(ctx, 'rgba(240,248,255,0.4)', face > 0 ? tail - (flame + 46) * size : tail + flame * size, y - 4 * size, 46 * size * speed, 1);
      }
    } else if (pose.surface === 'land') {
      rect(ctx, 'rgba(4,12,24,0.34)', x - half * 0.95, pose.y - 1, half * 1.9, 3);
      if (speed > 0.1) {
        for (let i = 0; i < 6; i++) {
          const u = (ms / 330 + i / 6) % 1;
          ctx.globalAlpha = (1 - u) * 0.7;
          puff(ctx, look.snow, x - face * half * (0.8 + u * 0.55), pose.y - u * 9 * size, (1.5 + u * 3.5) * size);
        }
        ctx.globalAlpha = 1;
      }
    }

    ctx.save();
    if (afloat) {
      // Nothing under the water line shows.
      const line = pose.y + bob + (pose.surface === 'hole' ? 3 : 2) * size;
      ctx.beginPath();
      ctx.rect(x - half * 1.4, 0, half * 2.8, line);
      ctx.clip();
    }
    if (craft) {
      const boat = pictureOf('craft', '#5d6c78', size);
      ctx.translate(Math.round(x), Math.round(pose.y + bob - 14 * size));
      ctx.scale(face * scale, scale);
      ctx.drawImage(boat, -Math.round(boat.width / 2), 0);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    // Going down: ships settle by the stern and list, aircraft drop on their nose, vehicles just burn out.
    const naval = isNaval(f.type);
    const sink = naval ? easeInOut(pose.down) * art.line * 0.36 : craft ? pose.down * 4 : 0;
    const under = f.type === 'submarine' ? (1 - pose.risen) * art.line * 1.1 : 0;
    ctx.translate(Math.round(x), Math.round(y + (sink + under) * size));
    const tilt = pose.down === 0 ? (afloat ? Math.sin(ms / 620 + seed) * 0.018 : pose.surface === 'air' ? clamp((before.y - pose.y) * -0.05, -0.2, 0.2) : 0)
      : easeOut(pose.down) * (f.type === 'aircraft' ? 0.5 : naval ? -0.21 : 0.05);
    if (tilt !== 0) ctx.rotate(tilt * face);
    ctx.scale(face * scale, scale);
    ctx.drawImage(picture, -Math.round(picture.width / 2), -Math.round(art.line * stepOf(size)) - PAD);
    ctx.restore();

    if (pose.surface === 'water' || craft) wake(pose, half * (pose.down > 0 ? 0.8 : 0.94), ms, pose.down > 0 ? 0 : speed, seed);
    if (f.type === 'submarine' && pose.risen > 0 && pose.risen < 1) {
      for (let i = 0; i < 8; i++) drawSplash(ctx, x + (i / 7 - 0.5) * half * 1.7, pose.y, clamp(pose.risen * 1.1 - hash(i, 73) * 0.12, 0, 1), 0.42 * size, i, look.crest);
    }

    if (firing && ms < gone && firing.kind !== 'bomb' && firing.kind !== 'torpedo') {
      const t = (ms - firing.at) / 170;
      const spot = muzzleOf(f, ms);
      if (flashes) glow(ctx, '#ffd27a', spot.x, spot.y, 24 * size, (1 - t) * 0.9);
      puff(ctx, '#fff6cf', spot.x, spot.y, (1 - t) * 5 * size);
      puff(ctx, '#ffb03c', spot.x + face * 5 * size, spot.y, (1 - t) * 3.4 * size);
    }
    // What was hit keeps smoking, what was lost burns.
    const landed = ends.get(f.key);
    if (f.loss && landed !== undefined && ms > landed + 120 && (f.loss.destroyed || f.loss.damage >= 12)) {
      const heavy = f.loss.destroyed ? 1.25 : f.loss.damage >= 30 ? 0.95 : 0.66;
      drawSmoke(ctx, x - face * half * 0.14, y - art.line * size * (f.type === 'aircraft' ? 0.1 : 0.5) + sink * size * 0.7, ms, seed, heavy * size, f.loss.destroyed || f.loss.damage >= 30);
    }
    if (ms > gone && ms < gone + 1900) {
      [0, 210, 430].forEach((late, i) => drawBlast(ctx, x + (i - 1) * half * 0.55, y - art.line * size * (0.35 + (i % 2) * 0.25), ms - gone - late, 1.15 * size, seed + i * 31, flashes));
    }
  };

  /** Where a unit's fire comes from, in units of its artwork from the middle and up from the water line. */
  const MUZZLE: Record<UnitType, [number, number]> = {
    surface_fleet: [44, 16], icebreaker_combat: [38, 19], submarine: [30, 8], aircraft: [18, -9], ground_forces: [38, 23], missile_battery: [13, 46],
  };
  const muzzleOf = (f: Fighter, ms: number): { x: number; y: number } => {
    const pose = poseAt(f, ms);
    const [mx, my] = MUZZLE[f.type];
    return { x: pose.x + (pose.flip ? -1 : 1) * mx * pose.size, y: pose.y - (my + (pose.surface === 'craft' ? 7 : 0)) * pose.size };
  };

  // --- Shots
  const drawShot = (shot: Shot, index: number, ms: number, flashes: boolean): void => {
    if (ms < shot.at || ms > shot.land + 1400) return;
    const dir = shot.side === 'attacker' ? 1 : -1;
    // A shot that goes wide still falls among the enemy.
    const wide = { x: w * (0.5 + dir * (0.1 + hash(index, 11) * 0.34)), y: lerp(shore, h, 0.16 + hash(index, 12) * 0.66) };
    const aim = shot.to ? bodyOf(shot.to, shot.land) : wide;
    const shooter = keys.get(shot.from);
    const from = shooter ? muzzleOf(shooter, shot.at) : bodyOf(shot.from, shot.at);
    const tx = aim.x + (hash(index, 13) - 0.5) * 14 * k;
    let ty = aim.y + (hash(index, 14) - 0.5) * 8 * k;
    let { x: sx, y: sy } = from;
    if (shot.kind === 'bomb') {
      // Let go just short of the target, from where the aircraft are.
      sx = tx - 34 * k;
      sy = Math.min(sy, h * 0.32);
    }
    if (shot.stopped) ty = Math.min(ty, horizon * (0.55 + hash(index, 15) * 0.4));
    if (shot.kind === 'torpedo') {
      sy = Math.max(sy, shore + 6);
      ty = (shot.to && keys.has(shot.to) ? poseAt(keys.get(shot.to)!, shot.land).y : ty) + 2;
    }
    const arc = shot.kind === 'missile' ? h * (operation === 'strike' ? 0.26 : 0.13) : shot.kind === 'shell' ? h * 0.045 : 0;
    const at = (u: number): [number, number] => [
      lerp(sx, tx, u),
      shot.kind === 'bomb' ? lerp(sy, ty, u * u)
        : shot.kind === 'torpedo' ? lerp(sy, ty, Math.min(1, u * 1.6)) : lerp(sy, ty, u) - Math.sin(u * Math.PI) * arc,
    ];
    const t = (ms - shot.at) / (shot.land - shot.at);
    // A missile leaves a trail that hangs in the air for a while.
    if (shot.kind === 'missile' && ms < shot.land + 420) {
      const fade = 1 - span(ms, shot.land, shot.land + 420);
      for (let i = 0; i < 16; i++) {
        const u = i / 16;
        if (u > t) break;
        const [px, py] = at(u);
        ctx.globalAlpha = fade * (0.15 + 0.5 * (u / Math.max(0.2, Math.min(1, t))));
        puff(ctx, '#d6dee5', px, py - (Math.min(1, t) - u) * 4, 1 + (Math.min(1.4, t) - u) * 2.6 * k);
      }
      ctx.globalAlpha = 1;
    }
    if (t < 1) {
      const [x, y] = at(t);
      const [bx, by] = at(Math.max(0, t - 0.05));
      if (shot.kind === 'torpedo') {
        for (let i = 0; i < 12; i++) {
          const [px, py] = at(Math.max(0, t - i * 0.045));
          ctx.globalAlpha = 0.95 - i * 0.075;
          rect(ctx, '#f3fbff', px, py + Math.sin(i * 1.7 + ms / 60), 6 * k, 1.6 * k);
        }
        ctx.globalAlpha = 1;
      } else if (shot.kind === 'bomb') {
        rect(ctx, INK, x - 3 * k, y - 2 * k, 7 * k, 5 * k);
        rect(ctx, '#d3dde5', x - 2 * k, y - k, 5 * k, 3 * k);
      } else {
        const hot = shot.kind === 'missile' ? '#ff9a3c' : mix(s.colors[shot.side], '#fff2c0', 0.65);
        if (flashes) glow(ctx, hot, x, y, 11 * k, 0.8);
        for (let i = 1; i <= 5; i++) rect(ctx, i < 3 ? '#fff3c0' : hot, lerp(x, bx, i * 0.7), lerp(y, by, i * 0.7), 3 * k, 2 * k);
        rect(ctx, '#fffdf0', x, y - k, 4 * k, 3 * k);
      }
      return;
    }
    const since = ms - shot.land;
    if (shot.to || shot.stopped || !scene.isWater(tx, ty)) {
      drawBlast(ctx, tx, ty, since, (shot.to ? (shot.big ? 1.25 : 0.8) : 0.55) * k, index * 17, flashes);
      if (shot.to && shot.kind === 'torpedo') drawSplash(ctx, tx, ty, since / 700, 1.5 * k, index, look.crest);
    } else drawSplash(ctx, tx, ty, since / 640, 1.1 * k, index * 7, look.crest);
    if (shot.to && shot.big && since < 300) {
      // A ring of pressure: this one counted.
      const u = since / 300;
      const r = (8 + easeOut(u) * 34) * k;
      ctx.fillStyle = `rgba(255,246,208,${0.9 - u * 0.9})`;
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * TAU;
        ctx.fillRect(Math.round(tx + Math.cos(a) * r), Math.round(ty + Math.sin(a) * r * 0.55), 2, 2);
      }
    }
  };

  // --- Sea, sky and weather
  const drawAurora = (ms: number): void => {
    for (let x = 0; x < w; x += 2) {
      const sway = Math.sin(x / 34 + s.seed + ms / 2600) * 0.5 + Math.sin(x / 13 - ms / 1700) * 0.22;
      const y = horizon * (0.34 + sway * 0.2);
      const shine = 0.16 + 0.14 * Math.sin(x / 9 + s.seed + ms / 900);
      ctx.globalAlpha = Math.max(0.04, shine);
      ctx.fillStyle = '#56e6a5';
      ctx.fillRect(x, Math.round(y), 2, Math.round(horizon * 0.2));
      ctx.fillStyle = '#7a8cf0';
      ctx.fillRect(x, Math.round(y - horizon * 0.1), 2, Math.round(horizon * 0.1));
    }
    ctx.globalAlpha = 1;
  };

  const floes = Array.from({ length: Math.round(4 + s.terrain.ice * 24) }, (_, i) => ({
    x: hash(s.seed + 20, i), depth: Math.pow(hash(s.seed + 21, i), 0.8), wide: 0.6 + hash(s.seed + 22, i) * 0.9, seed: i,
  })).sort((a, b) => a.depth - b.depth);

  const drawSea = (ms: number): void => {
    const open = s.terrain.ground === 'water';
    const top = open ? horizon : shore + 7;
    const flow = drift(ms);
    // Swell: rows of dashes, wider and slower the nearer they are.
    for (let row = 0; row < 11; row++) {
      const t = (row + 0.6) / 11;
      const y = lerp(top + 2, h, t * t * 0.55 + t * 0.45);
      const near = (y - horizon) / (h - horizon);
      const gap = 26 + near * 46;
      const shift = Math.sin(ms / 1500 + row * 1.7) * 9 * near + hash(row, 25) * gap - flow * (0.4 + near);
      for (let x = ((shift % gap) + gap) % gap - gap; x < w; x += gap) {
        const lift = Math.sin(x / 31 + ms / 700 + row) * (1 + near * 2.2);
        const wide = (5 + near * 17) * (0.7 + hash(row, Math.round((x - shift) / gap)) * 0.6);
        if (islet && y < shore + 7 && x + wide > islet.from) continue;
        rect(ctx, lift < -0.6 ? look.crest : rgba(look.crest, 0.42), x, y + lift, wide, near > 0.55 ? 2 : 1);
        if (near > 0.3) rect(ctx, 'rgba(3,14,28,0.28)', x + 2, y + lift + (near > 0.55 ? 2 : 1), wide * 0.9, 1);
      }
    }
    floes.forEach(floe => {
      const y = lerp(top + 5, h - 3, floe.depth);
      const near = (y - horizon) / (h - horizon);
      const wide = (9 + near * 34) * floe.wide * k;
      const span_ = w + wide * 2;
      const x = ((((floe.x * span_ + ms / 420 - flow * (0.5 + near)) % span_) + span_) % span_) - wide;
      if (islet && y < shore + 9 && x + wide > islet.from) return;
      const lift = Math.sin(ms / 640 + floe.seed) * 0.9;
      const high = Math.max(1, Math.round(1 + near * 3.4 * k));
      rect(ctx, 'rgba(3,14,28,0.35)', x + 1, y + lift + high, wide, high);
      rect(ctx, look.face, x + wide * 0.04, y + lift + 1, wide * 0.94, high + 1);
      rect(ctx, look.ice[0], x, y + lift - high * 0.6, wide, high);
      rect(ctx, look.snow, x + wide * 0.12, y + lift - high * 1.2, wide * (0.4 + hash(floe.seed, 27) * 0.4), high);
    });
  };

  /** Merchant ship and buoys: the line a blockade draws, and whether it holds. */
  const cordonX = w * 0.5;
  const drawCordon = (ms: number): void => {
    const come = easeOut(span(ms, 200, plan.close - 200));
    const leave = easeInOut(span(ms, plan.stamp + 60, plan.end + 500));
    const size = 0.62 * k;
    const half = (PROPS.merchant.w * size) / 2;
    // It waits before the line. Then it turns back, or sails through.
    const x = lerp(lerp(w + half, cordonX + half + 12 * k, come), s.success ? w * 0.78 : w * 0.3, leave);
    const y = shore + (h - shore) * 0.1;
    const picture = pictureOf('merchant', '#a8632f', size);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, y + 1);
    ctx.clip();
    ctx.translate(Math.round(x), Math.round(y + Math.sin(ms / 480)));
    if (!(s.success && leave > 0.1)) ctx.scale(-1, 1);
    ctx.drawImage(picture, -Math.round(picture.width / 2), -Math.round(30 * stepOf(size)));
    ctx.restore();
    for (let i = 0; i < 6; i++) rect(ctx, '#ffffff', x - half + i * half * 0.34, y + (i % 2), 6 * k, 1);
  };
  const drawBuoys = (ms: number): void => {
    const built = span(ms, ENTER_MS * 0.4, ENTER_MS + 300) * 6;
    const broken = s.success ? 0 : easeInOut(span(ms, plan.stamp + 60, plan.end));
    const spot = (i: number): [number, number] => {
      const t = i / 5;
      return [cordonX + Math.sin(i * 2.1) * 3 + broken * (i % 2 ? 22 : -26) * k * (0.5 + hash(i, 44)), lerp(shore + (h - shore) * 0.16, h * 0.97, t) + Math.sin(ms / 380 + i) * 1.2];
    };
    for (let i = 0; i < 6; i++) {
      if (built <= i) continue;
      const [x, y] = spot(i);
      const size = lerp(0.7, 1.25, i / 5) * k;
      if (i > 0 && broken === 0) {
        const [px, py] = spot(i - 1);
        for (let q = 1; q < 8; q++) rect(ctx, rgba(s.colors.attacker, 0.95), lerp(px, x, q / 8), lerp(py, y, q / 8) - 1, 2, 1);
      }
      const lit = broken === 0 && Math.floor(ms / 230 + i) % 3 === 0;
      rect(ctx, INK, x - 5 * size, y - 11 * size, 10 * size, 12 * size);
      rect(ctx, s.colors.attacker, x - 4 * size, y - 10 * size, 8 * size, 10 * size);
      rect(ctx, '#ffffff', x - 4 * size, y - 6 * size, 8 * size, 2.4 * size);
      rect(ctx, lit ? '#fff3c4' : '#8a6a3a', x - 2 * size, y - 15 * size, 4 * size, 4 * size);
      if (lit) glow(ctx, '#ffd98a', x, y - 13 * size, 12 * size, 0.7);
      rect(ctx, '#ffffff', x - 7 * size, y + size, 14 * size, 1);
    }
  };

  const drawFort = (ms: number, flashes: boolean): void => {
    if (!fort) return;
    const { x, y, size } = fort;
    const hit = ends.get(FORT);
    const struck = shots.some(shot => shot.to === FORT && ms >= shot.land && ms < shot.land + 90);
    // The old flag comes down with the result, then the new one goes up.
    const change = s.captured ? span(ms, plan.stamp + 80, plan.end - 40) : 0;
    drawFlag(ctx, x - 40 * size, y, size, change < 0.45 ? s.colors.defender : s.colors.attacker, change < 0.45 ? 1 - change / 0.45 : (change - 0.45) / 0.55, ms);
    const picture = pictureOf('post', s.colors.defender, size, struck ? 'lit' : 'whole');
    rect(ctx, 'rgba(4,12,24,0.3)', x - 44 * size, y - 1, 92 * size, 3);
    ctx.drawImage(picture, Math.round(x - picture.width / 2), Math.round(y - 64 * stepOf(size)));
    if (hit !== undefined && ms > hit + 100) drawSmoke(ctx, x + 12 * size, y - 30 * size, ms, 77, 0.9 * size, (s.captured || plan.shots.filter(p => p.to === FORT).length > 1) && ms > hit);
    if (operation !== 'strike') return;
    // Tracers and searchlights reach for the raid while it is overhead.
    raids.forEach((at, r) => {
      if (ms < at - 200 || ms > at + 480) return;
      for (let i = 0; i < 14; i++) {
        const u = ((ms - at) / 340 + hash(i, r + 81) + 1) % 1;
        const [px, py] = [x - 26 * size - hash(i, 82) * w * 0.3 * u, y - 30 * size - u * (y - 16)];
        rect(ctx, `rgba(255,232,150,${0.95 - u * 0.7})`, px, py, 2, 4 * k);
        if (flashes && i % 5 === 0 && u > 0.8) puff(ctx, '#3a444e', px, py, 3 * k);
      }
    });
  };

  /** A strike is aimed before it is flown: brackets close on the target. */
  const drawAim = (ms: number): void => {
    if (operation !== 'strike' || ms > ENTER_MS + 260 || ms < 160) return;
    const targets = plan.fort ? [bodyOf(FORT, ms)] : shown.filter(f => f.side === 'defender').map(f => bodyOf(f.key, ms));
    const t = easeOut(span(ms, 160, ENTER_MS));
    if (ms > ENTER_MS && Math.floor(ms / 65) % 2) return;
    targets.forEach(({ x, y }) => {
      const r = lerp(58, 26, t) * k;
      const arm = 9 * k;
      const color = '#ffdf6b';
      [-1, 1].forEach(a => [-1, 1].forEach(b => {
        rect(ctx, color, a < 0 ? x - r : x + r - arm, y + b * r * 0.8, arm, 2);
        rect(ctx, color, x + a * r - (a > 0 ? 1 : 0), b < 0 ? y - r * 0.8 : y + r * 0.8 - arm + 2, 2, arm);
      }));
    });
  };

  /** Streaks racing past: in a chase it is the sea that moves. */
  const drawRush = (ms: number): void => {
    const force = ms < plan.stamp ? 1 : 1 - span(ms, plan.stamp, plan.end);
    if (force <= 0) return;
    ctx.fillStyle = `rgba(255,255,255,${0.34 * force})`;
    for (let i = 0; i < 18; i++) {
      const y = horizon * 0.5 + hash(i, 54) * (h - horizon * 0.5);
      const x = w + 60 - ((ms * (0.5 + hash(i, 55) * 0.5) + hash(i, 56) * (w + 120)) % (w + 120));
      ctx.fillRect(Math.round(x), Math.round(y), 18 + Math.round(hash(i, 57) * 26), 1);
    }
  };

  /** The unexpected gets the stage to itself for a second. Returns signs to write above units. */
  const drawSurprise = (ms: number, flashes: boolean): { text: string; x: number; y: number; color: string }[] => {
    const { surprise } = plan;
    if (!surprise || ms < surprise.at) return [];
    const t = span(ms, surprise.at, surprise.at + SURPRISE_MS);
    const { kind, helps } = surprise;
    if (kind === 'storm') {
      // The blizzard stays, thinner, until the end.
      const force = t < 1 ? Math.min(1, t * 4) : 0.4;
      ctx.fillStyle = `rgba(206,224,236,${0.36 * force})`;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `rgba(255,255,255,${0.9 * force})`;
      for (let i = 0; i < 170; i++) {
        const x = w + 20 - ((ms * (0.35 + hash(i, 61) * 0.35) + hash(i, 62) * (w + 40)) % (w + 40));
        const y = (hash(i, 63) * h + ms * 0.1) % h;
        ctx.fillRect(Math.round(x), Math.round(y), 5 + Math.round(hash(i, 64) * 9), 1);
      }
      return [];
    }
    if (t >= 1) return [];
    const standing = (f: Fighter): boolean => !f.loss?.destroyed || ms < (ends.get(f.key) ?? 0);
    const victims = shown.filter(f => f.side !== helps && standing(f));
    const helped = shown.filter(f => f.side === helps && standing(f));
    const fade = Math.min(1, t * 6, (1 - t) * 4);
    if (kind === 'critical' || kind === 'friendly') {
      const spot = victims.length > 0 ? bodyOf(victims[0].key, ms) : bodyOf(FORT, ms);
      [0, 150, 270].forEach((late, i) => drawBlast(ctx, spot.x + (i - 1) * 17 * k, spot.y - (6 - (i % 2) * 10) * k, ms - surprise.at - 130 - late, 1.5 * k, 700 + i * 37, flashes));
      return kind === 'friendly' ? victims.slice(0, 1).map(f => ({ text: '!', ...bodyOf(f.key, ms), color: '#ff6b61' })) : [];
    }
    if (kind === 'heroic') {
      // Light falls on those who hold.
      const lit = helped.length > 0 ? helped.map(f => bodyOf(f.key, ms)) : [bodyOf(FORT, ms)];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      lit.forEach(({ x, y }) => {
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = `rgba(255,216,120,${0.09 * fade})`;
          const wide = (14 + i * 8) * k;
          ctx.fillRect(Math.round(x - wide), 0, Math.round(wide * 2), Math.round(y + 14 * k));
        }
      });
      ctx.restore();
      return [];
    }
    if (kind === 'reinforced') {
      const color = s.colors[helps];
      const from = helps === 'attacker' ? 0 : w;
      const dir = helps === 'attacker' ? 1 : -1;
      const fresh: UnitType[] = ['aircraft', 'aircraft', s.terrain.ground === 'water' ? 'surface_fleet' : 'ground_forces'];
      fresh.forEach((type, i) => {
        const u = Math.sin(easeOut(span(t, i * 0.08, 0.7 + i * 0.08)) * Math.PI);
        const size = 0.62 * k;
        const picture = pictureOf(type, color, size);
        const x = from + dir * (-50 + u * 118) * k;
        const y = type === 'aircraft' ? h * (0.22 + i * 0.09) : lerp(horizon, shore, s.terrain.ground === 'water' ? 1.12 : 0.7);
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.scale(dir, 1);
        ctx.drawImage(picture, -Math.round(picture.width / 2), -Math.round(ART[type].line * stepOf(size)));
        ctx.restore();
      });
      return [];
    }
    // Caught off guard, or left with nothing that works.
    return victims.map(f => {
      const { x, y } = bodyOf(f.key, ms);
      if (kind === 'failure') drawSmoke(ctx, x, y, ms * 1.4, Math.round(x), 0.8 * k, false);
      return { text: kind === 'ambush' ? '!' : '?', x, y: y - (18 + Math.abs(Math.sin(t * 9)) * 6) * k, color: kind === 'ambush' ? '#ff6b61' : '#ffd24a' };
    });
  };

  // --- The camera
  /** Pushes in on whoever is being hit, holds for the last blow, and pulls back so that the result shows everything. */
  const cameraAt = (ms: number): { x: number; y: number; zoom: number } => {
    const open = 1 - easeInOut(span(ms, 0, ENTER_MS * 0.85));
    let zoom = 1 + open * 0.14;
    let x = 0.5 + open * 0.12;
    let y = 0.5 - open * 0.16;
    plan.volleys.forEach((volley, i) => {
      const last = i === plan.volleys.length - 1;
      const from = volley.at + 40;
      const to = last ? plan.stamp : volley.at + 520;
      const push = easeInOut(span(ms, from, from + 200)) * (1 - easeInOut(span(ms, to, to + (last ? 420 : 200))));
      const target = volley.side === 'attacker' ? 0.68 : 0.32;
      zoom += push * (last ? 0.16 : 0.09);
      x += push * (target - 0.5) * 0.8;
      y += push * 0.05;
    });
    if (plan.surprise) {
      const push = easeInOut(span(ms, plan.surprise.at, plan.surprise.at + 180)) * (1 - easeInOut(span(ms, plan.surprise.at + SURPRISE_MS - 220, plan.surprise.at + SURPRISE_MS)));
      zoom += push * 0.12;
      x += push * (plan.surprise.kind === 'heroic' || plan.surprise.kind === 'reinforced' ? 1 : -1) * (plan.surprise.helps === 'attacker' ? -0.1 : 0.1);
    }
    return { zoom, x: clamp(x, 0.5 / zoom, 1 - 0.5 / zoom), y: clamp(y, 0.5 / zoom, 1 - 0.5 / zoom) };
  };

  const label = (target: Ctx, text: string, x: number, y: number, size: number, color: string, frame: StageFrame): void => {
    target.font = `800 ${size}px system-ui, sans-serif`;
    target.textAlign = 'center';
    target.textBaseline = 'alphabetic';
    target.lineJoin = 'round';
    target.lineWidth = size * 0.28;
    target.strokeStyle = INK;
    target.fillStyle = color;
    const half = target.measureText(text).width / 2 + size * 0.4;
    const px = clamp(x, frame.x + half, frame.x + frame.w - half);
    const py = clamp(y, frame.y + size * 1.2, frame.y + frame.h - size * 0.4);
    target.strokeText(text, px, py);
    target.fillText(text, px, py);
  };

  /** Draws the scene as it is `ms` after the start. After the end it idles: water, smoke, flag and snow go on. */
  return (target, ms, options, frame) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    if (winter) drawAurora(ms);
    drawSea(ms);
    drawFort(ms, options.flashes);
    if (operation === 'blockade') drawCordon(ms);
    // Far to near: what stands on the ground, what flies over it, what floats in front.
    const depth = (f: Fighter): number => {
      const pose = poseAt(f, ms);
      return pose.surface === 'air' ? shore : pose.y;
    };
    const order = shown.map(f => [depth(f), f] as const).sort((a, b) => a[0] - b[0]);
    order.filter(([y]) => y <= shore).forEach(([, f]) => drawUnit(f, ms, options.flashes));
    if (operation === 'blockade') drawBuoys(ms);
    order.filter(([y]) => y > shore).forEach(([, f]) => drawUnit(f, ms, options.flashes));
    shots.forEach((shot, i) => drawShot(shot, i, ms, options.flashes));
    drawAim(ms);
    if (chase) drawRush(ms);
    const signs = drawSurprise(ms, options.flashes);
    // Light snow in front of everything, a little of it even in summer.
    ctx.fillStyle = 'rgba(240,248,255,0.75)';
    for (let i = 0; i < w / (winter ? 5 : 16); i++) {
      const size = i % 7 === 0 ? 2 : 1;
      const x = (hash(s.seed + 30, i) * w + ms / (30 + (i % 5) * 9) - drift(ms) * 2) % w;
      ctx.fillRect(Math.round((x + w) % w), Math.round((hash(s.seed + 31, i) * h + ms / (22 + (i % 4) * 8)) % h), size, size);
    }
    if (options.flashes) {
      const flash = hits.reduce((most, shot) => (shot.big && keys.get(shot.to!)?.loss?.destroyed && ms >= shot.land && ms < shot.land + 150
        ? Math.max(most, 1 - (ms - shot.land) / 150) : most), 0);
      const stamped = ms >= plan.stamp && ms < plan.stamp + 170 ? 1 - (ms - plan.stamp) / 170 : 0;
      const strength = Math.max(flash * 0.26, stamped * 0.32);
      if (strength > 0) {
        ctx.fillStyle = `rgba(255,240,208,${strength})`;
        ctx.fillRect(0, 0, w, h);
      }
    }
    // Black bars open like a curtain.
    const bars = Math.round((1 - easeOut(span(ms, 80, ENTER_MS * 0.8))) * h * 0.16);
    if (bars > 0) {
      rect(ctx, '#02060c', 0, 0, w, bars);
      rect(ctx, '#02060c', 0, h - bars, w, bars);
    }

    // --- Through the camera
    const camera = cameraAt(ms);
    let jx = 0;
    let jy = 0;
    if (options.shake) {
      const jolt = hits.reduce((most, shot) => {
        const long = shot === lastHit ? 360 : 200;
        return ms >= shot.land && ms < shot.land + long ? Math.max(most, (shot === lastHit ? 1.5 : shot.big ? 1 : 0.4) * (1 - (ms - shot.land) / long)) : most;
      }, 0);
      const stamped = ms >= plan.stamp && ms < plan.stamp + 220 ? 1 - (ms - plan.stamp) / 220 : 0;
      const force = Math.max(jolt * 3, stamped * 3.4) * k;
      jx = Math.sin(ms / 13) * force;
      jy = Math.cos(ms / 17) * force;
    }
    const cw = w / camera.zoom;
    const ch = h / camera.zoom;
    const cx = clamp(camera.x * w - cw / 2 + jx, 0, w - cw);
    const cy = clamp(camera.y * h - ch / 2 + jy, 0, h - ch);
    target.imageSmoothingEnabled = false;
    target.drawImage(buffer, cx, cy, cw, ch, frame.x + (cw === w ? jx * 2 : 0), frame.y + (ch === h ? jy * 2 : 0), frame.w, frame.h);

    // --- Numbers, sharp and never cut off
    const toX = (x: number): number => frame.x + ((x - cx) / cw) * frame.w;
    const toY = (y: number): number => frame.y + ((y - cy) / ch) * frame.h;
    const type = clamp((frame.w / frame.dpr) * 0.032, 14, 22) * frame.dpr;
    signs.forEach(sign => label(target, sign.text, toX(sign.x), toY(sign.y), type * 1.9, sign.color, frame));
    const taken: [number, number][] = [];
    shown.forEach(f => {
      const end = ends.get(f.key);
      if (!f.loss || end === undefined || ms < end) return;
      const { x } = bodyOf(f.key, ms);
      const pose = poseAt(f, ms);
      const pop = 1 + (1 - easeOut(span(ms, end, end + 240))) * 0.7;
      const px = toX(x);
      const over = toY(pose.y - (f.type === 'aircraft' ? 20 : ART[f.type].line * 0.98) * pose.size);
      let py = clearOf(options.keep, px, over, type * pop, type * pop * 1.4);
      // Numbers of neighbours line up instead of overprinting. Those sent under the stamp line up downwards.
      const step = py > over ? 0.35 : -0.35;
      while (taken.some(([ox, oy]) => Math.abs(ox - px) < type * 2.8 && Math.abs(oy - py) < type)) py += type * step;
      taken.push([px, py]);
      label(target, f.loss.destroyed ? 'LOST' : `-${f.loss.damage}`, px, py, type * pop, f.loss.destroyed ? '#ff8d84' : '#ffd24a', frame);
    });
    shots.forEach((shot, i) => {
      const t = span(ms, shot.land, shot.land + 620);
      if (!shot.to || shot.big || shot.amount <= 0 || t <= 0 || t >= 1) return;
      const { x, y } = bodyOf(shot.to, shot.land);
      target.globalAlpha = Math.min(1, (1 - t) * 2.5);
      const sx = toX(x + (hash(i, 19) - 0.5) * 20 * k);
      const sy = clearOf(options.keep, sx, toY(y - (16 + easeOut(t) * 18) * k), type * 0.85, type * 1.2);
      label(target, `-${shot.amount}`, sx, sy, type * 0.85, '#ffffff', frame);
      target.globalAlpha = 1;
    });
  };
};

