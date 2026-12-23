import type { FactionId } from '../../types/game';
import { hash, lerp, makeCanvas, mix, rgb } from '../map/util';
import { BAYER, wave } from './ice';
import { drawLamp, drawSmoke, snowfall } from './props';
import { SHIP_AT, SHIP_W, SHIP_WATER, shipSprite } from './ship';
import type { ShipColors } from './ship';
import { makeSky } from './sky';
import type { SkyLook } from './sky';
import type { Painter } from './stage';

type Ctx = CanvasRenderingContext2D;

interface Scene {
  sky: SkyLook;
  sea: string;
  /** Land behind the water: rock, snow, height as a share of the sky, and how jagged. */
  land: { rock: string; snow: string; tall: number; sharp: number; seed: number };
  /** x is the middle of the picture's subject, y the waterline. */
  back(ctx: Ctx, t: number, x: number, shore: number, w: number): void;
  front(ctx: Ctx, t: number, x: number, y: number, w: number): void;
}

const box = (ctx: Ctx, x: number, y: number, w: number, h: number, fill: string): void => {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
};

const lamp = (ctx: Ctx, t: number, x: number, y: number, color: string, phase: number): void => {
  if ((t + phase) % 1.6 < 0.3) box(ctx, x, y, 1, 1, color);
};

const RUSSIAN: ShipColors = { hull: '#15171f', stripe: '#e8edf2', house: '#b5312c', bridge: '#dfe5ea' };
const EUROPEAN: ShipColors = { hull: '#25408f', stripe: '#ffd24a', house: '#e6ebf1', bridge: '#ffffff' };

/** A white ball on a hill, listening. */
const dome = (ctx: Ctx, x: number, y: number, r: number): void => {
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.round(Math.sqrt(r * r - dy * dy));
    box(ctx, x - half, y - r + dy, half * 2, 1, dy < 0 ? '#eef5f9' : '#a9bccb');
    box(ctx, x + Math.round(half * 0.4), y - r + dy, Math.max(1, Math.round(half * 0.6)), 1, dy < 0 ? '#bccedb' : '#7d93a6');
  }
  box(ctx, x - r + 1, y, r * 2 - 2, 2, '#4c6073');
};

const carrier = (ctx: Ctx, t: number, x: number, y: number): void => {
  const left = x - 62;
  for (let i = 0; i < 13; i++) {
    const from = i < 4 ? 0 : 4 + Math.round((i - 4) * 0.8);
    const to = 126 - Math.max(0, i - 2) * 2;
    box(ctx, left + from, y - 13 + i, to - from, 1, i === 0 ? '#93a5b6' : i < 3 ? '#3a4a5c' : mix('#5e7185', '#22303f', i / 13));
  }
  box(ctx, left + 4, y - 13, 118, 1, '#c3d0db');
  // The island, its mast and radar
  box(ctx, left + 74, y - 25, 17, 12, '#6b7e92');
  box(ctx, left + 76, y - 29, 12, 5, '#8092a5');
  box(ctx, left + 74, y - 25, 17, 1, '#a9b9c8');
  for (let i = 0; i < 5; i++) box(ctx, left + 76 + i * 3, y - 22, 2, 1, '#ffd58a');
  for (let i = 0; i < 4; i++) box(ctx, left + 77 + i * 3, y - 27, 2, 1, '#ffd58a');
  box(ctx, left + 81, y - 41, 1, 12, '#93a5b6');
  const arm = Math.round(Math.abs(Math.cos(t * 1.8)) * 5);
  box(ctx, left + 81 - arm, y - 36, arm * 2 + 1, 1, '#c3d0db');
  lamp(ctx, t, left + 81, y - 42, '#ff6b61', 0);
  // Aircraft waiting on deck
  for (const at of [12, 26, 40, 54, 102]) {
    box(ctx, left + at, y - 16, 9, 2, '#46586b');
    box(ctx, left + at, y - 18, 2, 2, '#46586b');
    box(ctx, left + at + 7, y - 16, 1, 1, '#bfe6ff');
    box(ctx, left + at + 2, y - 14, 1, 1, '#22303f');
  }
  for (let i = 0; i < 11; i++) lamp(ctx, t, left + 8 + i * 11, y - 13, '#ffe9a8', i * 0.13);
  wake(ctx, t, left + 4, y, 116);
};

const jet = (ctx: Ctx, x: number, y: number): void => {
  box(ctx, x, y, 9, 2, '#2b3a4b');
  box(ctx, x - 1, y - 2, 2, 2, '#2b3a4b');
  box(ctx, x + 2, y + 1, 4, 2, '#1d2936');
  box(ctx, x + 9, y, 2, 1, '#2b3a4b');
  box(ctx, x - 4, y, 3, 1, '#ffb066');
  box(ctx, x - 9, y, 5, 1, '#8f6a5a');
};

const wake = (ctx: Ctx, t: number, x: number, y: number, w: number): void => {
  for (let i = 0; i < w; i += 3) {
    const n = wave(i * 0.4 + t * 3);
    if (n > 0.35) box(ctx, x + i, y - (n > 0.75 ? 1 : 0), 3, 1, n > 0.6 ? '#e4f3fa' : '#94bed2');
  }
};

const freighter = (ctx: Ctx, t: number, x: number, y: number): void => {
  const left = x - 64;
  const boxes = ['#e0483b', '#ffc93c', '#3f8fd0', '#4fb58a', '#e8894a', '#c9d3dc'];
  for (let col = 0; col < 13; col++) {
    const high = 3 + Math.floor(hash(col, 31) * 3);
    for (let r = 0; r < high; r++) {
      const fill = boxes[Math.floor(hash(col, r + 7) * boxes.length)];
      box(ctx, left + 32 + col * 7, y - 18 - r * 5, 6, 4, fill);
      box(ctx, left + 32 + col * 7, y - 18 - r * 5, 6, 1, mix(fill, '#ffffff', 0.35));
      box(ctx, left + 34 + col * 7, y - 17 - r * 5, 1, 3, mix(fill, '#0a1424', 0.3));
    }
  }
  box(ctx, left + 12, y - 38, 17, 25, '#e6ebf0');
  box(ctx, left + 9, y - 42, 23, 5, '#f7f9fb');
  box(ctx, left + 10, y - 40, 21, 2, '#17263a');
  for (let i = 0; i < 5; i++) box(ctx, left + 11 + i * 4, y - 40, 2, 1, '#ffd58a');
  for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) box(ctx, left + 14 + i * 4, y - 34 + r * 5, 2, 2, hash(i, r) > 0.3 ? '#ffd58a' : '#40566f');
  box(ctx, left + 4, y - 32, 7, 19, '#e0483b');
  box(ctx, left + 4, y - 29, 7, 3, '#ffc93c');
  for (let i = 0; i < 14; i++) {
    const to = 130 - Math.round(Math.max(0, i - 1) * 0.6);
    box(ctx, left + (i > 9 ? i - 9 : 0), y - 14 + i, to - (i > 9 ? i - 9 : 0), 1, i === 0 ? '#ff8a72' : i > 9 ? '#7a2420' : mix('#c23a31', '#5b1b1f', i / 14));
  }
  lamp(ctx, t, left + 20, y - 44, '#ffffff', 0.4);
  wake(ctx, t, left + 2, y, 122);
};

const turbine = (ctx: Ctx, t: number, x: number, y: number, tall: number, phase: number): void => {
  for (let i = 0; i < tall; i++) box(ctx, x, y - i, i < tall * 0.5 ? 2 : 1, 1, i % 9 < 5 ? '#e6eef4' : '#c4d3df');
  const long = tall * 0.46;
  for (let b = 0; b < 3; b++) {
    const a = t * 1.1 + phase + (b * Math.PI * 2) / 3;
    for (let i = 1; i < long; i++) {
      box(ctx, x + Math.cos(a) * i, y - tall + Math.sin(a) * i, i < long * 0.5 ? 2 : 1, 1, '#f5fafc');
    }
  }
  lamp(ctx, t, x, y - tall - 1, '#ff6b61', phase);
};

const crane = (ctx: Ctx, x: number, y: number, tall: number): void => {
  const c = '#2a1a22';
  box(ctx, x, y - tall, 2, tall, c);
  box(ctx, x + 8, y - tall, 2, tall, c);
  box(ctx, x - 14, y - tall, 32, 2, c);
  box(ctx, x + 3, y - tall - 7, 2, 7, c);
  for (let i = 0; i < 14; i++) box(ctx, x + 3 - i, y - tall - 7 + Math.floor(i / 2), 1, 1, c);
  box(ctx, x - 10, y - tall + 2, 1, Math.round(tall * 0.4), '#50343c');
};

const vessel = (ctx: Ctx, t: number, x: number, y: number, colors: ShipColors, reach: number): void => {
  const left = Math.round(x - SHIP_W / 2);
  const top = y - SHIP_WATER + Math.round(Math.sin(t * 1.2) * 0.8);
  drawSmoke(ctx, t, left + SHIP_AT.funnel[0], top + SHIP_AT.funnel[1]);
  ctx.drawImage(shipSprite(colors), 0, 0, SHIP_W, y + 2 - top, left, top, SHIP_W, y + 2 - top);
  drawLamp(ctx, t, left + SHIP_AT.lamp[0], top + SHIP_AT.lamp[1], reach);
  lamp(ctx, t, left + SHIP_AT.mast[0], top + SHIP_AT.mast[1] - 1, '#ff6b61', 0);
  for (let i = 0; i < 18; i++) {
    const at = SHIP_W - 14 - ((t * 9 + hash(i, 5) * 110) % 110);
    const size = 4 + Math.floor(hash(i, 6) * 9);
    const dy = Math.round(Math.sin(t * 2 + i) * 0.8);
    box(ctx, left + at, y + dy, size, 2, i % 2 ? '#dcecf4' : '#b4d3e2');
    box(ctx, left + at, y + dy + 2, size, 1, '#3b6d8d');
  }
};

const SCENES: Partial<Record<FactionId, Scene>> = {
  usa: {
    sky: { low: rgb('#4fd6ff'), high: rgb('#3a63ff'), sunAt: 0.3, sun: rgb('#ffb38a') },
    sea: '#0d2f52',
    land: { rock: '#22405f', snow: '#dbe9f4', tall: 0.7, sharp: 1.5, seed: 12 },
    back(ctx, t, x, shore, w) {
      dome(ctx, x + w * 0.27, shore - 5, 5);
      dome(ctx, x + w * 0.36, shore - 3, 4);
      const p = (t * 0.11) % 1;
      jet(ctx, Math.round(lerp(-20, w + 30, p)), Math.round(shore * 0.3 - p * 8));
      jet(ctx, Math.round(lerp(-20, w + 30, p) - 17), Math.round(shore * 0.3 + 7 - p * 8));
    },
    front(ctx, t, x, y) {
      carrier(ctx, t, x, y);
    },
  },
  russia: {
    sky: { low: rgb('#ff7a6b'), high: rgb('#7a3cff'), sunAt: 0.62, sun: rgb('#ff5a4a') },
    sea: '#1a1c34',
    land: { rock: '#2b2036', snow: '#b7a9bd', tall: 0.3, sharp: 1, seed: 31 },
    back(ctx, t, x, shore, w) {
      crane(ctx, Math.round(x + w * 0.3), shore, 24);
      crane(ctx, Math.round(x + w * 0.4), shore, 19);
      for (const [at, tall] of [[-0.36, 21], [-0.31, 15], [0.18, 13]]) {
        const cx = Math.round(x + w * at);
        box(ctx, cx, shore - tall, 4, tall, '#231722');
        box(ctx, cx, shore - tall + 2, 4, 2, '#d8504a');
        drawSmoke(ctx, t + tall, cx + 2, shore - tall, 0.8);
      }
      for (let i = 0; i < 16; i++) box(ctx, x - w * 0.4 + i * w * 0.05, shore - 2 - Math.floor(hash(i, 3) * 4), 1, 1, '#ffc27a');
    },
    front(ctx, t, x, y, w) {
      vessel(ctx, t, x, y, RUSSIAN, w * 0.25);
    },
  },
  china: {
    sky: { low: rgb('#ffd24a'), high: rgb('#ff5a7a'), sunAt: 0.68, sun: rgb('#ffcf6b') },
    sea: '#3a2340',
    land: { rock: '#4a2c4a', snow: '#f0c9b4', tall: 0.24, sharp: 1.6, seed: 57 },
    back(ctx, _t, x, shore, w) {
      const sx = Math.round(x + w * 0.37);
      for (let dy = -13; dy <= 0; dy++) {
        const half = Math.round(Math.sqrt(169 - dy * dy));
        if (dy % 4 === -1) continue;
        box(ctx, sx - half, shore + dy, half * 2, 1, dy < -8 ? '#fff0b8' : dy < -4 ? '#ffd873' : '#ffb052');
      }
    },
    front(ctx, t, x, y) {
      freighter(ctx, t, x, y);
    },
  },
  eu: {
    sky: { low: rgb('#6bffb8'), high: rgb('#a06bff'), sunAt: 0.24, sun: rgb('#b99cff') },
    sea: '#122a55',
    land: { rock: '#26345e', snow: '#cfd8f2', tall: 0.52, sharp: 0.8, seed: 77 },
    back(ctx, t, x, shore, w) {
      turbine(ctx, t, Math.round(x - w * 0.34), shore + 1, 34, 0.4);
      turbine(ctx, t, Math.round(x + w * 0.3), shore + 1, 40, 1.7);
      turbine(ctx, t, Math.round(x + w * 0.42), shore + 1, 29, 3.1);
    },
    front(ctx, t, x, y, w) {
      vessel(ctx, t, x, y, EUROPEAN, w * 0.2);
    },
  },
};

/**
 * The home picture of a playable power: used on its card and to close the opening scene.
 * coast is where the water begins, as a share of the height.
 */
export const makeVignette = (faction: FactionId, w: number, h: number, coast = 0.6): Painter => {
  const scene = SCENES[faction] ?? SCENES.usa!;
  const shore = Math.round(h * coast);
  const water = Math.min(h - 5, shore + Math.round(Math.max(14, h * coast * 0.26)));
  const sky = makeSky(w, shore, scene.sky);
  const picture = new ImageData(w, shore);
  const { rock, snow, tall, sharp, seed } = scene.land;

  const land = makeCanvas(w, shore);
  const lc = land.getContext('2d')!;
  let last = 0;
  for (let x = 0; x < w; x++) {
    // The land stands back in the middle, where the subject is.
    const side = 0.45 + 0.75 * Math.abs((x / w) * 2 - 1);
    const n = Math.abs(wave(x / 30 + seed) * 2 - 1) * 0.6 + wave(x / 11 + seed) * 0.28 + wave(x / 3 + seed) * 0.12;
    const high = Math.round(Math.min(0.92, Math.pow(n, sharp) * tall * side * 1.6) * Math.min(shore, w * 0.45));
    const lit = high < last;
    last = high;
    for (let i = 0; i < high; i++) {
      const v = i / Math.max(1, high);
      const cap = v + hash(x >> 1, i >> 1) * 0.3 < 0.45;
      box(lc, x, shore - high + i, 1, 1, cap ? mix(snow, rock, lit ? 0.1 + v * 0.5 : 0.45 + v * 0.4) : mix(rock, scene.sea, v * 0.6));
    }
  }

  const sea = makeCanvas(w, h - shore);
  const sc = sea.getContext('2d')!;
  for (let y = 0; y < h - shore; y++) {
    for (let x = 0; x < w; x++) {
      const v = y / (h - shore) + BAYER[(y & 3) * 4 + (x & 3)] * 0.3;
      box(sc, x, y, 1, 1, mix(mix(scene.sea, '#ffffff', 0.16), mix(scene.sea, '#02060e', 0.55), Math.round(v * 5) / 5));
    }
  }
  const snowy = snowfall(Math.round((w * h) / 500));

  return {
    draw(ctx, t) {
      sky.paint(picture.data, t + seed, 0.95, 0);
      ctx.putImageData(picture, 0, 0);
      ctx.drawImage(land, 0, 0);
      scene.back(ctx, t, w / 2, shore, w);
      ctx.drawImage(sea, 0, shore);
      // The sky lies broken on the water
      for (let k = 0; k < h - shore; k++) {
        ctx.globalAlpha = 0.34 * (1 - k / (h - shore));
        ctx.drawImage(ctx.canvas, 0, Math.max(0, shore - 2 - k * 2), w, 1, Math.round(Math.sin(k * 0.8 + t * 2) * (1 + k * 0.06)), shore + k, w, 1);
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 9; i++) {
        const y = shore + 3 + Math.floor(hash(i, 41) * (h - shore - 4));
        const size = 4 + Math.round(hash(i, 42) * 12 * ((y - shore) / (h - shore) + 0.4));
        const x = Math.round(((hash(i, 43) * (w + 40) - t * (1 + ((y - shore) / 10))) % (w + 40) + w + 40) % (w + 40)) - 20;
        box(ctx, x, y, size, 1, '#dcecf4');
        box(ctx, x + 1, y - 1, Math.max(1, size - 3), 1, '#f6fbfd');
        box(ctx, x + 1, y + 1, size - 1, 1, '#4c7c99');
      }
      scene.front(ctx, t, Math.round(w / 2), water, w);
      snowy(ctx, w, h, t, 0);
    },
  };
};
