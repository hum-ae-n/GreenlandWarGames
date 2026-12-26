// The pictures on the cards of the zones, drawn pixel by pixel. Any moment can be painted from nothing.
import { factionColor } from '../../ui/factionVisuals';
import { hash, mix } from '../map/util';
import type { drawLandmark } from '../landmarks/art';
import type { PlaceBase, PlaceDetail, PlaceMoment, PlaceScene } from './scenes';

type Ctx = CanvasRenderingContext2D;

export const PLACE_W = 64;
export const PLACE_H = 44;
/** The waterline of most places. */
const SEA = 24;

interface Kit {
  c: Ctx;
  /** Seconds. */
  t: number;
  m: PlaceMoment;
  /** The colours of the season. */
  look: { sky: [string, string, string]; sea: [string, string]; rock: string; snow: string; ground: string; ice: string };
}

const SUMMER: Kit['look'] = { sky: ['#5fa3cf', '#9ccfe0', '#ffe3b0'], sea: ['#2f7fa6', '#123f63'], rock: '#5a6472', snow: '#f1f7fa', ground: '#6f8a5c', ice: '#e4f2f7' };
const WINTER: Kit['look'] = { sky: ['#0b1734', '#1c3560', '#4a5f8f'], sea: ['#1c4a6e', '#0a2038'], rock: '#39445a', snow: '#c3d6e8', ground: '#a9bfd4', ice: '#b9d3e4' };

const box = (c: Ctx, x: number, y: number, w: number, h: number, fill: string): void => {
  c.fillStyle = fill;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};
const wave = (v: number): number => Math.sin(v) * 0.6 + Math.sin(v * 2.3 + 1.7) * 0.4;
const bob = ({ t }: Kit, phase = 0): number => Math.round(Math.sin(t * 1.3 + phase) * 0.7);
/** On for `on` of every `of` seconds. */
const blink = ({ t }: Kit, on = 0.4, of = 1.6, phase = 0): boolean => (t + phase) % of < on;

/** Hills with snow on top. `high` gives the height at each column. */
const hills = (k: Kit, foot: number, high: (x: number) => number, rock = k.look.rock, cap = 0.45): void => {
  for (let x = 0; x < PLACE_W; x++) {
    const h = Math.max(0, Math.round(high(x)));
    if (h === 0) continue;
    const lit = high(x + 1) > high(x);
    box(k.c, x, foot - h, 1, h, mix(rock, '#0a1424', lit ? 0 : 0.28));
    const snow = Math.round(h * cap + hash(x, h) * 2);
    if (h > 3 && snow > 0) box(k.c, x, foot - h, 1, snow, lit ? k.look.snow : mix(k.look.snow, '#5f7fa5', 0.4));
  }
};

const sky = (k: Kit): void => {
  const { c, t, m, look } = k;
  const [top, mid, low] = m.storm ? [mix(look.sky[0], '#4a5566', 0.7), mix(look.sky[1], '#66717f', 0.7), '#8b96a3'] : look.sky;
  for (let y = 0; y < PLACE_H; y += 2) {
    const v = y / SEA;
    box(c, 0, y, PLACE_W, 2, v < 0.55 ? mix(top, mid, v / 0.55) : mix(mid, low, Math.min(1, (v - 0.55) / 0.45)));
  }
  if (m.storm) return;
  if (m.winter) {
    for (let i = 0; i < 14; i++) if ((t * 0.7 + hash(i, 3) * 6) % 6 > 0.5) box(c, hash(i, 1) * 64, hash(i, 2) * 13, 1, 1, '#dfeaff');
    // The northern lights, in columns.
    for (let x = 4; x < 60; x++) {
      const v = wave(x * 0.16 + t * 0.35);
      if (v < -0.2) continue;
      c.globalAlpha = 0.16 + v * 0.22;
      box(c, x, 4 + wave(x * 0.09 + t * 0.2) * 3, 1, 5 + v * 4, x % 9 < 6 ? '#63f0b4' : '#8f9bff');
    }
    c.globalAlpha = 1;
  } else {
    // The sun that does not set.
    box(c, 50, 9, 5, 5, '#fff3c8');
    box(c, 51, 8, 3, 7, '#fff3c8');
    const drift = (t * 0.8) % 84;
    for (const [at, y, w] of [[6, 5, 11], [36, 3, 8]] as const) {
      const x = ((at + drift) % 84) - 14;
      box(c, x, y, w, 2, '#e9f5fa');
      box(c, x + 2, y - 1, w - 5, 1, '#ffffff');
    }
  }
};

const sea = (k: Kit, from = SEA, to = PLACE_H): void => {
  const { c, t, look } = k;
  for (let y = from; y < to; y++) box(c, 0, y, PLACE_W, 1, mix(look.sea[0], look.sea[1], (y - from) / Math.max(1, PLACE_H - from)));
  const glint = mix(look.sea[0], '#ffffff', 0.35);
  for (let i = 0; i < 26; i++) {
    const y = from + 1 + Math.floor(hash(i, 8) * (to - from - 1));
    if (Math.sin(t * 1.4 + hash(i, 9) * 9) > 0.25) box(c, (hash(i, 7) * 70 + t * 0.7) % 66 - 2, y, 2 + Math.round(hash(i, 6) * 2), 1, glint);
  }
};

/** Plates on the water. Fewer and smaller when the ice is low, one white sheet with cracks when it is shut. */
const floes = (k: Kit, from = SEA + 1, to = PLACE_H, left = 0, right = PLACE_W): void => {
  const { c, t, m, look } = k;
  const wide = right - left;
  if (m.ice > 0.68) {
    box(c, left, from, wide, to - from, look.ice);
    for (let i = 0; i < 7; i++) {
      let x = left + hash(i, 21) * wide;
      for (let y = from + 1; y < to; y++) {
        x += hash(i, y) > 0.5 ? 1 : -1;
        if (hash(i, y + 60) > 0.25 && x > left && x < right) box(c, x, y, 1, 1, mix(look.ice, look.sea[0], 0.42));
      }
    }
    for (let i = 0; i < 12; i++) box(c, left + hash(i, 25) * (wide - 4), from + hash(i, 26) * (to - from - 1), 2 + hash(i, 27) * 3, 1, '#ffffff');
    return;
  }
  const n = Math.round(m.ice * 34 * (wide / PLACE_W));
  for (let i = 0; i < n; i++) {
    const v = hash(i, 31);
    const y = from + Math.floor(v * (to - from - 1));
    const w = 2 + Math.round(hash(i, 32) * 5 * (0.5 + v));
    const x = left + ((hash(i, 33) * wide + t * (0.4 + v)) % wide);
    const cut = Math.min(w, right - x);
    box(c, x, y, cut, 1, look.ice);
    if (w > 4 && y + 1 < to) box(c, x + 1, y + 1, Math.max(1, cut - 2), 1, mix(look.ice, look.sea[1], 0.5));
  }
};

// ---------------------------------------------------------------- things

interface ShipLook {
  hull: string;
  house: string;
  long: number;
  /** Boxes on deck, or guns. */
  load?: 'boxes' | 'guns';
}

/** x is the bow side, y the waterline. */
const ship = (k: Kit, x: number, y: number, { hull, house, long, load }: ShipLook, phase = 0): void => {
  const { c } = k;
  const top = y + bob(k, phase);
  box(c, x, top - 3, long, 2, hull);
  box(c, x + 1, top - 1, long - 2, 1, mix(hull, '#000000', 0.45));
  box(c, x + long, top - 3, 1, 1, hull);
  box(c, x + 1, top - 7, 4, 4, house);
  box(c, x + 1, top - 6, 4, 1, k.m.winter ? '#ffd58a' : '#2a3e55');
  box(c, x + 2, top - 9, 1, 2, '#8b98a8');
  if (load === 'boxes') for (let i = 0; i < Math.floor((long - 7) / 3); i++) box(c, x + 7 + i * 3, top - 5 - (i % 2), 2, 2 + (i % 2), ['#e0483b', '#ffc93c', '#3f8fd0', '#4fb58a'][i % 4]);
  if (load === 'guns') {
    box(c, x + 7, top - 5, 3, 2, house);
    box(c, x + 9, top - 5, 3, 1, '#2b3542');
    if (blink(k)) box(c, x + 2, top - 10, 1, 1, '#ff6b61');
  }
};

const crane = (k: Kit, x: number, y: number, tall: number, color: string): void => {
  const { c, t } = k;
  box(c, x, y - tall, 1, tall, color);
  box(c, x + 3, y - tall, 1, tall, color);
  box(c, x, y - tall + 3, 4, 1, color);
  box(c, x - 5, y - tall, 13, 1, color);
  box(c, x + 1, y - tall - 2, 2, 2, color);
  const hook = Math.round((Math.sin(t * 0.7 + x) + 1) * 2);
  box(c, x - 4 + hook, y - tall + 1, 1, 4, mix(color, '#ffffff', 0.35));
  box(c, x - 5 + hook, y - tall + 5, 3, 2, '#ffc93c');
};

const house = (k: Kit, x: number, y: number, color: string): void => {
  const { c } = k;
  box(c, x, y - 3, 4, 3, color);
  box(c, x, y - 4, 4, 1, k.look.snow);
  box(c, x + 1, y - 5, 2, 1, k.look.snow);
  box(c, x + 1, y - 2, 1, 1, k.m.winter ? '#ffe08a' : '#22303f');
};

const dome = (k: Kit, x: number, y: number): void => {
  const { c } = k;
  box(c, x + 1, y - 6, 4, 1, '#ffffff');
  box(c, x, y - 5, 6, 3, '#eef4f8');
  box(c, x + 4, y - 5, 2, 3, '#b8c8d6');
  box(c, x + 1, y - 2, 4, 2, '#5f6f82');
};

const derrick = (k: Kit, x: number, y: number, tall: number, color: string): void => {
  for (let i = 0; i < tall; i++) {
    const half = Math.round((i / tall) * 3);
    box(k.c, x - half, y - tall + i, 1, 1, color);
    box(k.c, x + half, y - tall + i, 1, 1, color);
    if (i % 3 === 2) box(k.c, x - half, y - tall + i, half * 2 + 1, 1, mix(color, '#000000', 0.25));
  }
};

const berg = (k: Kit, x: number, y: number, size: number): void => {
  const { c } = k;
  for (let i = 0; i < size; i++) {
    const w = Math.round(size * 0.5 + i * 1.1);
    box(c, x - w / 2 + (i % 3 === 0 ? 1 : 0), y - size + i, w, 1, i < 2 ? '#ffffff' : '#dff0f7');
    box(c, x + w * 0.1, y - size + i, w * 0.4, 1, '#a4cbe0');
  }
  c.globalAlpha = 0.4;
  box(c, x - size * 0.7, y, size * 1.4, 2, '#8fc4dc');
  c.globalAlpha = 1;
};

/** The sign of whoever holds the place, in their colour. */
const banner = (k: Kit, x: number, y: number, tall = 11): void => {
  const { c, t, m } = k;
  box(c, x, y - tall, 1, tall, '#dbe5ee');
  if (!m.owner) {
    // A bare pole, waiting.
    box(c, x, y - tall - 1, 1, 1, '#ffd24a');
    return;
  }
  const color = factionColor(m.owner);
  for (let i = 0; i < 8; i++) {
    const dy = Math.round(Math.sin(t * 4 - i * 0.8) * 0.7);
    box(c, x + 1 + i, y - tall + dy, 1, 5, i % 4 === 3 ? mix(color, '#ffffff', 0.35) : color);
  }
};

// ---------------------------------------------------------------- kinds of place

const shoreLand = (k: Kit, top: (x: number) => number, to: (x: number) => number): void => {
  for (let x = 0; x < PLACE_W; x++) {
    const [a, b] = [Math.round(top(x)), Math.round(to(x))];
    if (b <= a) continue;
    box(k.c, x, a, 1, b - a, k.look.ground);
    box(k.c, x, b - 1, 1, 1, mix(k.look.ground, '#101820', 0.45));
  }
};

const BASES: Record<PlaceBase, (k: Kit) => void> = {
  // Two shores and the water that everybody wants to pass.
  strait: k => {
    hills(k, SEA, x => (x < 24 ? 14 - x * 0.55 + wave(x * 0.7) * 2 : x > 42 ? (x - 42) * 0.62 + wave(x * 0.6) * 2 : 0));
    sea(k);
    floes(k);
    shoreLand(k, x => (x < 14 ? 24 : 99), x => 34 - x * 0.7);
    shoreLand(k, x => (x > 50 ? 24 : 99), x => 24 + (x - 50) * 0.8);
  },
  pole: k => {
    hills(k, SEA, x => 2 + wave(x * 0.4) * 2, mix(k.look.ice, '#5f7fa5', 0.45), 0.3);
    box(k.c, 0, SEA, PLACE_W, PLACE_H - SEA, k.look.ice);
    floes({ ...k, m: { ...k.m, ice: Math.max(0.7, k.m.ice) } });
    // The first open water.
    if (k.m.ice < 0.85) for (let y = 34; y < 44; y++) box(k.c, 4 + (y - 34) * 0.7, y, 11 + (y % 3), 1, k.look.sea[0]);
  },
  // The sea cut open, so that what the lawyers mean can be seen.
  ridge: k => {
    sea(k, 13);
    floes(k, 13, 15);
    for (let x = 0; x < PLACE_W; x++) {
      const deep = Math.round(40 - Math.max(0, 19 - Math.abs(x - 33) * 0.85) - wave(x * 0.5) * 1.6);
      box(k.c, x, deep, 1, PLACE_H - deep, mix('#4d4358', '#17132a', (x % 5) / 9));
      box(k.c, x, deep, 1, 1, '#9b89a6');
    }
  },
  icecap: k => {
    hills(k, SEA, x => 15 + wave(x * 0.13) * 3 - Math.max(0, x - 40) * 0.42, k.look.rock, 0.72);
    shoreLand(k, () => SEA - 1, x => 29 + wave(x * 0.3) * 1.5 - x * 0.05);
    sea(k, 30);
    floes(k, 30);
    [['#d8453c', 5], ['#3f7fc4', 11], ['#f0bb3f', 17], ['#4c9f68', 23]].forEach(([color, x], i) => house(k, Number(x), 27 + (i % 2), String(color)));
    berg(k, 54, 37 + bob(k, 2), 8);
  },
  port: k => {
    hills(k, SEA - 1, x => 6 + wave(x * 0.22) * 3, k.look.rock, 0.35);
    shoreLand(k, () => SEA - 2, () => 28);
    for (let i = 0; i < 6; i++) {
      box(k.c, 2 + i * 5, 17 + (i % 3), 4, 8 - (i % 3), ['#7f8798', '#94856f', '#6f7f8f'][i % 3]);
      for (let y = 19; y < 25; y += 2) if (hash(i, y) > 0.35) box(k.c, 3 + i * 5 + (y % 2), y, 1, 1, k.m.winter ? '#ffd98a' : '#2c3a4b');
    }
    box(k.c, 0, 28, PLACE_W, 1, '#3a3f49');
    sea(k, 29);
    floes(k, 30);
  },
  tundra: k => {
    hills(k, SEA - 3, x => 4 + x * 0.12 + wave(x * 0.3) * 2, k.look.rock, 0.5);
    shoreLand(k, () => SEA - 3, x => 34 - x * 0.06 + wave(x * 0.25));
    for (let i = 0; i < 16; i++) box(k.c, hash(i, 51) * 62, 23 + hash(i, 52) * 8, 2, 1, mix(k.look.ground, k.look.snow, 0.5));
    sea(k, 35);
    floes(k, 35);
  },
  islands: k => {
    sea(k, SEA - 4);
    floes(k, SEA - 3);
    for (const [x, y, w, h] of [[2, 20, 17, 5], [25, 19, 20, 5], [50, 21, 14, 5], [-4, 33, 26, 7], [34, 32, 34, 8]] as const) {
      for (let i = 0; i < w; i++) {
        const v = 1 - Math.abs((i / w) * 2 - 1) ** 2.2;
        const high = Math.round(h * v + (hash(i, y) > 0.7 ? 1 : 0));
        box(k.c, x + i, y - high + 2, 1, high, k.look.ground);
        box(k.c, x + i, y - high + 2, 1, Math.ceil(high * 0.45), k.look.snow);
        box(k.c, x + i, y + 2, 1, 1, mix(k.look.ground, '#0a1424', 0.5));
      }
    }
  },
  open: k => {
    sea(k);
    floes(k);
  },
  fjord: k => {
    hills(k, SEA, x => 17 - Math.abs(((x + 6) % 22) - 11) * 1.25, k.look.rock, 0.5);
    shoreLand(k, () => SEA - 1, x => 30 - x * 0.05);
    sea(k, 31);
    floes(k, 31);
  },
  pack: k => {
    hills(k, SEA, x => 1.5 + wave(x * 0.5) * 1.5, mix(k.look.ice, '#5f7fa5', 0.4), 0.3);
    sea(k);
    floes({ ...k, m: { ...k.m, ice: Math.max(0.42, k.m.ice) } });
  },
};

// ---------------------------------------------------------------- the one thing

const CARGO: ShipLook = { hull: '#b5402f', house: '#e9eef3', long: 17, load: 'boxes' };
const BREAKER: ShipLook = { hull: '#1c2230', house: '#d8572f', long: 15 };
const SMALL: ShipLook = { hull: '#2f6fb0', house: '#f2f5f7', long: 7 };

const DETAILS: Record<PlaceDetail, (k: Kit) => void> = {
  // Every arm points south.
  signpost: k => {
    box(k.c, 32, 13, 2, 19, '#c9473d');
    for (let y = 13; y < 32; y += 4) box(k.c, 32, y, 2, 2, '#f4f7fa');
    box(k.c, 31, 10, 4, 3, '#ffd24a');
    [[34, 16, 9], [23, 19, 9], [34, 22, 7]].forEach(([x, y, w]) => {
      box(k.c, x, y, w, 2, '#8a5a34');
      box(k.c, x + 1, y, w - 2, 1, '#f0dcb0');
    });
  },
  // Three claimants in one hole, each with a pole.
  flags: k => {
    ['#ff5f56', '#4fd08a', '#ff9f6b'].forEach((color, i) => {
      const x = 27 + i * 6;
      box(k.c, x, 16 + (i % 2), 1, 7, '#dbe5ee');
      box(k.c, x + 1, 16 + (i % 2), 3, 2, color);
    });
    const x = 8 + ((k.t * 2.4) % 70) - 12;
    box(k.c, x, 28, 11, 3, '#5b6b7c');
    box(k.c, x + 4, 26, 3, 2, '#5b6b7c');
    box(k.c, x + 11, 29, 3, 1, '#fff0a8');
  },
  cranes: k => {
    crane(k, 40, 28, 17, '#e0a33c');
    crane(k, 53, 28, 14, '#e0a33c');
    ship(k, 32, 37, { ...CARGO, long: 22 });
  },
  icebreaker: k => {
    ship(k, 20, 34, { ...BREAKER, long: 24 });
    box(k.c, 27, 23 + bob(k), 6, 6, '#d8572f');
    box(k.c, 28, 24 + bob(k), 4, 1, '#ffe08a');
    // The channel behind it.
    for (let i = 0; i < 18; i++) box(k.c, 19 - i, 34 + (i % 2), 1, 2, k.look.sea[0]);
    for (let i = 0; i < 5; i++) if (blink(k, 0.5, 1, i * 0.2)) box(k.c, 45 + i, 34 - (i % 2), 2, 1, '#ffffff');
  },
  buoy: k => {
    const y = 34 + bob(k);
    box(k.c, 31, y - 8, 2, 6, '#d8453c');
    box(k.c, 29, y - 2, 6, 3, '#d8453c');
    box(k.c, 29, y, 6, 1, '#f4f7fa');
    if (blink(k, 0.7, 2)) {
      box(k.c, 31, y - 10, 2, 2, '#fff0a8');
      k.c.globalAlpha = 0.3;
      box(k.c, 28, y - 12, 8, 6, '#fff0a8');
      k.c.globalAlpha = 1;
    }
  },
  queue: k => {
    for (let i = 0; i < 4; i++) ship(k, 2 + i * 16, 31 + (i % 2) * 7, { ...CARGO, hull: ['#b5402f', '#2f6fb0', '#3b7a57', '#6a5a8c'][i], long: 13 }, i * 1.7);
  },
  // Both shores have sent somebody.
  boats: k => {
    const x = Math.round(Math.sin(k.t * 0.5) * 3);
    ship(k, 20 + x, 31, { ...SMALL, hull: '#d8453c' });
    ship(k, 37 - x, 35, SMALL, 2);
  },
  convoy: k => {
    ship(k, 44, 38, BREAKER);
    ship(k, 24, 38, CARGO, 1);
    ship(k, 5, 38, { ...CARGO, hull: '#2f6fb0', long: 15 }, 2);
  },
  container: k => {
    ship(k, 18, 38, { ...CARGO, hull: '#2d5d8c', long: 30 });
    crane(k, 54, 28, 14, '#5f86a8');
  },
  // The third of the three is being looked at.
  dock: k => {
    dome(k, 6, 24);
    box(k.c, 26, 32, 32, 3, '#6b7480');
    box(k.c, 26, 23, 1, 9, '#6b7480');
    box(k.c, 57, 23, 1, 9, '#6b7480');
    ship({ ...k, t: 0 }, 32, 32, { hull: '#c8402f', house: '#f2f5f7', long: 20 });
    if (blink(k, 0.15, 0.7)) box(k.c, 44 + Math.floor(k.t % 3), 29, 2, 2, '#fff6c0');
  },
  forsale: k => {
    box(k.c, 26, 13, 1, 17, '#7a5230');
    box(k.c, 47, 13, 1, 17, '#7a5230');
    box(k.c, 23, 12, 28, 12, '#f4efe0');
    box(k.c, 24, 13, 26, 10, '#c9473d');
    // 5 of 60, in dots.
    for (let i = 0; i < 24; i++) box(k.c, 26 + (i % 8) * 3, 14 + Math.floor(i / 8) * 3, 2, 2, i < 2 ? '#ffe08a' : '#8c2a26');
    box(k.c, 6, 25, 5, 2, '#50606f');
    derrick(k, 10, 28, 9, '#50606f');
  },
  tunnel: k => {
    box(k.c, 1, 22, 12, 9, '#6b7480');
    box(k.c, 3, 24, 8, 7, '#0a0f18');
    box(k.c, 4, 23, 6, 1, '#0a0f18');
    // The barrier has been down since the announcement.
    for (let i = 0; i < 8; i++) box(k.c, 12 + i, 28, 1, 1, i % 4 < 2 ? '#ff6b61' : '#ffffff');
    if (blink(k)) box(k.c, 12, 26, 1, 1, '#ff6b61');
    ship(k, 30, 36, SMALL);
  },
  derrick: k => {
    derrick(k, 34, 20, 13, '#7b8794');
    box(k.c, 28, 20, 13, 2, '#59646f');
    // Not today.
    box(k.c, 45, 14, 7, 5, '#f4f7fa');
    for (let i = 0; i < 5; i++) box(k.c, 46 + i, 14 + i, 1, 1, '#ff4a40');
    box(k.c, 48, 19, 1, 4, '#8a5a34');
  },
  parcel: k => {
    const fall = (k.t * 2.2) % 26;
    const x = 36 + Math.round(Math.sin(k.t * 0.9) * 3);
    box(k.c, x - 4, fall, 9, 2, '#ff9f6b');
    box(k.c, x - 3, fall - 1, 7, 1, '#ffd0b0');
    box(k.c, x - 3, fall + 2, 1, 2, '#dbe5ee');
    box(k.c, x + 3, fall + 2, 1, 2, '#dbe5ee');
    box(k.c, x - 2, fall + 4, 5, 4, '#a8743c');
    box(k.c, x, fall + 4, 1, 4, '#ffe08a');
    house(k, 8, 31, '#c9473d');
    house(k, 14, 30, '#5b8f6a');
  },
  aground: k => {
    const { c } = k;
    c.save();
    c.translate(30, 34);
    // On two steps instead of a slope: the pixels stay square.
    for (let i = 0; i < 20; i++) {
      const y = -Math.floor(i / 4);
      box(c, i, y - 3, 1, 4, i % 9 === 8 ? '#e8edf2' : '#2f6fb0');
      if (i > 2 && i < 8) box(c, i, y - 8, 1, 5, '#e9eef3');
      if (i > 9 && i < 18) box(c, i, y - 5, 1, 2, i % 3 ? '#ffc93c' : '#e0483b');
    }
    c.restore();
    if (blink(k, 0.5, 1)) box(c, 35, 22, 1, 1, '#ff6b61');
  },
  yard: k => {
    crane(k, 47, 30, 18, '#d8453c');
    for (let i = 0; i < 8; i++) box(k.c, 34 + i * 3, 25 - (i % 7 === 0 ? 1 : 0), 1, 6, '#8b98a8');
    box(k.c, 33, 30, 24, 1, '#8b98a8');
    box(k.c, 34, 27, 11, 4, '#b5402f');
    if (blink(k, 0.15, 0.6)) box(k.c, 45, 27, 2, 2, '#fff6c0');
  },
  radar: k => {
    dome(k, 32, 26);
    dome(k, 40, 25);
    box(k.c, 49, 14, 1, 11, '#9fb0c0');
    const arm = Math.round(Math.abs(Math.cos(k.t * 1.6)) * 4);
    box(k.c, 49 - arm, 13, arm * 2 + 1, 2, '#dbe5ee');
    if (blink(k)) box(k.c, 49, 11, 1, 1, '#ff6b61');
  },
  mine: k => {
    box(k.c, 33, 17, 10, 8, '#4d4650');
    box(k.c, 35, 19, 6, 6, '#0d0f16');
    box(k.c, 34, 18, 8, 1, '#a8743c');
    // A cart, and a barrier in front of it.
    box(k.c, 44, 24, 5, 2, '#8b98a8');
    box(k.c, 45, 22, 3, 2, ['#c07bff', '#5fe0c0'][Math.floor(k.t) % 2]);
    for (let i = 0; i < 9; i++) box(k.c, 34 + i, 26, 1, 1, i % 4 < 2 ? '#ff6b61' : '#ffffff');
  },
  tent: k => {
    [[34, 26], [43, 25]].forEach(([x, y]) => {
      for (let i = 0; i < 5; i++) box(k.c, x + 4 - i, y - 5 + i, i * 2 + 1, 1, i < 2 ? '#7d8f58' : '#5f7043');
      box(k.c, x + 4, y - 2, 1, 2, '#1d2517');
    });
    // The date is not known yet.
    const y = 12 + bob(k);
    box(k.c, 41, y, 3, 1, '#ffd24a');
    box(k.c, 43, y + 1, 1, 1, '#ffd24a');
    box(k.c, 42, y + 2, 1, 1, '#ffd24a');
    box(k.c, 42, y + 4, 1, 1, '#ffd24a');
  },
  vault: k => {
    // The wedge in the hill that keeps the seeds.
    box(k.c, 34, 13, 5, 13, '#9aa7b4');
    box(k.c, 33, 15, 1, 11, '#6d7986');
    box(k.c, 35, 14, 3, 4, blink(k, 1, 2) ? '#8ff0e0' : '#5fc8c0');
    box(k.c, 35, 21, 3, 5, '#222c38');
    // A coal mine with its cable way.
    box(k.c, 7, 20, 7, 6, '#6b4a35');
    box(k.c, 9, 22, 3, 4, '#0d0f16');
    box(k.c, 14, 17, 1, 9, '#7a5230');
    for (let i = 0; i < 18; i++) box(k.c, 14 + i, 17 + Math.round(i * 0.15), 1, 1, '#3c4654');
    box(k.c, 15 + ((k.t * 3) % 16), 19, 2, 2, '#2a2f38');
    ship(k, 44, 38, SMALL);
  },
  flame: k => {
    platform(k, 36, 32);
    const f = Math.floor(k.t * 6) % 3;
    box(k.c, 52, 13, 1, 9, '#8b98a8');
    box(k.c, 51 + (f === 1 ? 1 : 0), 8 - (f % 2), 2, 5, '#ff8a3c');
    box(k.c, 52, 10, 1, 3, '#ffe08a');
    ship(k, 6, 36, { ...SMALL, hull: '#d8453c' });
  },
  rig: k => {
    platform(k, 10, 31);
    ship(k, 41, 37, { ...SMALL, long: 9 });
    // The net, and those who follow it.
    box(k.c, 38, 33 + bob(k), 1, 4, '#dbe5ee');
    for (let i = 0; i < 3; i++) box(k.c, 40 + i * 5 + Math.round(Math.sin(k.t * 2 + i) * 2), 24 + Math.round(Math.cos(k.t * 1.7 + i) * 2), 2, 1, '#ffffff');
  },
  volcano: k => {
    hills(k, SEA, x => Math.max(0, 17 - Math.abs(x - 20) * 0.9), '#3a3540', 0.35);
    box(k.c, 18, 7, 5, 2, '#ff7a3c');
    for (let i = 0; i < 5; i++) {
      const up = (k.t * 1.6 + i * 1.7) % 8;
      k.c.globalAlpha = 1 - up / 9;
      box(k.c, 19 + Math.round(wave(up + i) * 2) + up * 0.5, 6 - up, 3, 2, '#9a8f9c');
    }
    k.c.globalAlpha = 1;
    // What the gap is known for.
    const x = ((k.t * 2) % 50) + 12;
    box(k.c, x, 35, 1, 3, '#9fb0c0');
    box(k.c, x - 5, 38, 11, 1, mix(k.look.sea[1], '#ffffff', 0.25));
  },
  bergs: k => {
    for (let i = 0; i < 3; i++) berg(k, 14 + ((i * 17 + k.t * 1.1) % 46), 32 + i * 4, 9 - i);
  },
  bear: k => {
    const y = 34 + bob(k);
    box(k.c, 22, y, 22, 3, '#ffffff');
    box(k.c, 24, y + 3, 18, 1, '#8fc4dc');
    const w = '#fff8e6';
    box(k.c, 28, y - 6, 9, 4, w);
    box(k.c, 37, y - 7 + (blink(k, 1.2, 4) ? 1 : 0), 4, 3, w);
    box(k.c, 41, y - 5 + (blink(k, 1.2, 4) ? 1 : 0), 1, 1, '#1c2230');
    box(k.c, 29, y - 2, 2, 2, '#e4d9bf');
    box(k.c, 34, y - 2, 2, 2, '#e4d9bf');
  },
  // One looks at the ice, the other looks at the one that looks at the ice.
  research: k => {
    ship(k, 38, 33, { hull: '#d8453c', house: '#f2f5f7', long: 18 });
    dome(k, 49, 30 + bob(k));
    ship(k, 5, 39, { hull: '#f2f5f7', house: '#d5dde5', long: 16 }, 2);
    box(k.c, 15, 36 + bob(k, 2), 2, 2, '#ff5a3c');
    if (blink(k, 0.8, 1.6)) for (let i = 0; i < 6; i++) box(k.c, 23 + i * 3, 33 - Math.round(i * 0.4), 1, 1, '#fff0a8');
  },
};

/** A rig on four legs. */
const platform = (k: Kit, x: number, y: number): void => {
  for (let i = 0; i < 4; i++) box(k.c, x + 1 + i * 5, y - 8, 2, 12, '#c98a2c');
  box(k.c, x - 1, y - 11, 21, 3, '#e0a33c');
  box(k.c, x + 1, y - 15, 7, 4, '#dfe6ec');
  for (let i = 0; i < 3; i++) box(k.c, x + 2 + i * 2, y - 14, 1, 1, k.m.winter ? '#ffd98a' : '#2c3a4b');
  derrick(k, x + 13, y - 11, 11, '#8b98a8');
};

/** Where the holder's flag stands, clear of what the place is known for. */
const FLAG_AT: Partial<Record<PlaceBase, [number, number]>> = { strait: [4, 24], pole: [47, 32], ridge: [3, 13], open: [2, 26], pack: [3, 27], islands: [3, 19], tundra: [2, 24], port: [2, 18], fjord: [24, 25], icecap: [28, 25] };

/** Middle and foot of a landmark, 16 wide: on firm ground where there is some, clear of the flag and of what the place is known for. */
const LANDMARK_AT: Record<PlaceBase, [number, number]> = {
  strait: [22, 27], pole: [16, 34], ridge: [18, 16], open: [22, 27], pack: [18, 30], islands: [21, 27], tundra: [22, 27], port: [21, 25], fjord: [21, 27], icecap: [17, 27],
};
/** Two places have something in the middle that nobody should build in front of. */
const LANDMARK_BESIDE: Partial<Record<PlaceDetail, [number, number]>> = { rig: [48, 27], volcano: [46, 27] };
const AFLOAT: readonly PlaceBase[] = ['strait', 'open', 'pack', 'ridge'];

const falling = (k: Kit): void => {
  const { c, t, m } = k;
  const n = m.storm ? 70 : m.winter ? 16 : 0;
  for (let i = 0; i < n; i++) {
    const speed = m.storm ? 26 : 5;
    const y = (hash(i, 71) * 50 + t * speed * (0.6 + hash(i, 72) * 0.6)) % 48;
    const x = (hash(i, 73) * 80 + (m.storm ? t * 40 : Math.sin(t + i) * 2)) % 70;
    box(c, x - 3, y - 2, m.storm ? 3 : 1, 1, '#f2f8fc');
  }
};

/** Paints a place as it is t seconds in, over whatever was there. A landmark needs its own painter, which comes later than this file. */
export const paintPlace = (ctx: Ctx, { base, detail }: PlaceScene, m: PlaceMoment, t: number, paintLandmark?: typeof drawLandmark): void => {
  const k: Kit = { c: ctx, t, m, look: m.winter ? WINTER : SUMMER };
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  sky(k);
  BASES[base](k);
  // A building site stands behind what the place is known for.
  if (m.site) crane(k, 56, base === 'ridge' ? 13 : SEA, 15, '#ffd24a');
  DETAILS[detail](k);
  if (m.landmark && paintLandmark) {
    const [lx, ly] = LANDMARK_BESIDE[detail] ?? LANDMARK_AT[base];
    // Where there is only water, somebody has paid for an island.
    if (AFLOAT.includes(base)) {
      box(ctx, lx - 11, ly - 1, 22, 2, k.look.snow);
      box(ctx, lx - 9, ly + 1, 18, 1, k.look.rock);
    }
    paintLandmark(ctx, m.landmark, lx, ly, 16, { winter: m.winter, owner: m.owner ?? undefined });
  }
  const [x, y] = FLAG_AT[base] ?? [2, 26];
  banner(k, x, y);
  if (m.navy) ship(k, 45, 43, { hull: '#65758a', house: mix('#8a99ab', factionColor(m.navy), 0.5), long: 15, load: 'guns' }, 3);
  falling(k);
};
