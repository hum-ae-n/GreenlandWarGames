import { ZONES } from '../../data/zones';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { paintLandMask } from '../map/land';
import { clamp, hash, lerp, makeCanvas, rgb } from '../map/util';
import type { Rgb } from '../map/util';
import { BAYER, TILE_W, iceSheet, wave } from '../title/ice';

/** The same world as the map: the pole is 0,0, a zone hex has radius 100, y grows downwards. */
const HALF_X = 1700;
const HALF_Y = 1300;
const CELL = 5;
const COLS = (HALF_X * 2) / CELL;
const ROWS = (HALF_Y * 2) / CELL;
const HEX = 100;

interface Ground {
  /** Colour of the land, or 0 alpha where there is sea. */
  color: Uint8ClampedArray;
  /** Distance from the pole at which the melt reaches this cell. */
  hold: Float32Array;
}

let ground: Ground | null = null;

const GRID = Float32Array.from({ length: 128 * 128 }, (_, i) => hash(i, 55));

/** Smooth 0..1 noise over the plane, from a small table: the world has a third of a million cells. */
const cloud = (x: number, y: number): number => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const top = (yi & 127) * 128;
  const low = ((yi + 1) & 127) * 128;
  const l = xi & 127;
  const r = (xi + 1) & 127;
  const a = GRID[top + l] + (GRID[top + r] - GRID[top + l]) * u;
  return a + (GRID[low + l] + (GRID[low + r] - GRID[low + l]) * u - a) * v;
};

const surface = (): Ground => {
  if (ground) return ground;
  const canvas = makeCanvas(COLS, ROWS);
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  c.setTransform(1 / CELL, 0, 0, 1 / CELL, COLS / 2, ROWS / 2);
  paintLandMask(c);
  const color = c.getImageData(0, 0, COLS, ROWS).data;
  const hold = new Float32Array(COLS * ROWS);
  const ridgeAbove = new Float32Array(COLS);
  // Forest, tundra, rock and snow, from the lowest ground up
  const ramp = ['#27434a', '#335450', '#446653', '#5b745f', '#74858a', '#93a5b2', '#b9cbd8', '#dbe8f0', '#f1f8fb'].map(rgb);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      const o = i * 4;
      const wx = (x - COLS / 2) * CELL;
      const wy = (y - ROWS / 2) * CELL;
      const r = Math.sqrt(wx * wx + wy * wy);
      if (color[o + 3] > 127) {
        const cap = color[o + 2] > 127;
        const bare = color[o + 1] > 127;
        const ridge = 1 - Math.abs(cloud(x / 21 + 9, y / 21) * 2 - 1);
        const rough = ridge * 0.62 + cloud(x / 7, y / 7 + 40) * 0.28;
        const lit = rough - ridgeAbove[x];
        ridgeAbove[x] = rough;
        const cold = cap ? 0.62 : bare ? 0.4 : 0.24 - r / 5200;
        const height = rough * (cap ? 0.35 : 0.62) + cold + clamp(lit * 1.6, -0.12, 0.12);
        const d = BAYER[(y & 3) * 4 + (x & 3)] * 0.06;
        const pick: Rgb = ramp[clamp(Math.floor((height + d) * ramp.length), 0, ramp.length - 1)];
        color[o] = pick[0];
        color[o + 1] = pick[1];
        color[o + 2] = pick[2];
        color[o + 3] = 255;
      } else {
        color[o + 3] = 0;
        const warm = (wx * 0.75 - wy * 0.3) / (r + 1);
        hold[i] = r * (1 + warm * 0.3) + (cloud(x / 13 + 20, y / 13 + 60) - 0.5) * 170 + (cloud(x / 4, y / 4) - 0.5) * 50;
      }
    }
  }
  return (ground = { color, hold });
};

/** Does the slow part ahead of time. */
export const warmWorld = (): void => {
  surface();
  iceSheet();
};

export interface Eye {
  x: number;
  y: number;
  /** Height over the ice, in map units. */
  up: number;
  /** Direction of flight in radians; 0 looks to the top of the map. */
  turn: number;
  /** How far the eye looks down: 0 is the horizon, half a circle's quarter is straight down. */
  tilt: number;
}

/** The colour laid over the flight, one mood for each power. */
export interface Grade {
  sea: Rgb;
  haze: Rgb;
  sky: Rgb;
  glow: Rgb;
}

export const GRADES: Partial<Record<FactionId, Grade>> = {
  usa: { sea: rgb('#0f3f6b'), haze: rgb('#7fb6d8'), sky: rgb('#0a1f47'), glow: rgb('#5ad0ff') },
  russia: { sea: rgb('#2a2447'), haze: rgb('#d98a7e'), sky: rgb('#2a1233'), glow: rgb('#ff7a6b') },
  china: { sea: rgb('#2d2f56'), haze: rgb('#f0bd86'), sky: rgb('#3a1c46'), glow: rgb('#ffd24a') },
  eu: { sea: rgb('#1b2f6b'), haze: rgb('#a9a6e6'), sky: rgb('#171440'), glow: rgb('#8bffc4') },
};

const ICE = ['#a9cbdf', '#b9d7e7', '#cbe3ef', '#dceef6'].map(rgb);

/**
 * Draws the polar world from the air, one row at a time: without a roll every row lies at one distance,
 * so this costs two additions and a look-up for each pixel. melt is the distance from the pole at which the ice ends,
 * broken how far the rest has come apart, 0 to 1.
 */
export const drawWorld = (picture: ImageData, eye: Eye, melt: number, broken: number, grade: Grade, t: number): void => {
  const { width: w, height: h, data: out } = picture;
  const { color, hold } = surface();
  const { gap, tone } = iceSheet();
  const focal = Math.max(w, h * 0.9) * 0.62;
  const sin = Math.sin(eye.tilt);
  const cos = Math.cos(eye.tilt);
  const ax = Math.sin(eye.turn);
  const ay = -Math.cos(eye.turn);
  const { sea, haze, sky, glow } = grade;
  const apart = 2 + broken * 17;
  const gone = Math.round(broken * 7);
  const light = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    light[x] = clamp(wave(x * 0.022 + t * 0.2 + eye.turn * 3) * 1.6 - 0.4, 0, 1) * (0.5 + 0.5 * wave(x * 0.33 + t));
  }

  for (let y = 0; y < h; y++) {
    const dy = y - h * 0.42 * cos - (h / 2) * (1 - cos);
    const down = sin * focal + cos * dy;
    if (down <= focal * 0.012) {
      // Sky, brighter towards the horizon, with a curtain of light
      const v = clamp(1 + (down / focal) * 2.2, 0, 1);
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const d = BAYER[(y & 3) * 4 + (x & 3)];
        const a = Math.round((Math.pow(v, 5) + d * 0.12) * 12) / 12;
        const b = Math.round((light[x] * v * (1 - Math.pow(v, 6)) * 0.9 + d * 0.1) * 9) / 9;
        out[o] = lerp(sky[0], haze[0], a) + glow[0] * b * 0.6;
        out[o + 1] = lerp(sky[1], haze[1], a) + glow[1] * b * 0.6;
        out[o + 2] = lerp(sky[2], haze[2], a) + glow[2] * b * 0.6;
        out[o + 3] = 255;
      }
      continue;
    }
    const unit = eye.up / down;
    const ahead = (cos * focal - sin * dy) * unit;
    // Mist hides what is far off, but not what lies straight below a high eye.
    const mist = clamp((ahead / (eye.up * 5.5 + 160) - 0.35) * 0.8, 0, 0.94) * cos;
    const clear = 1 - mist;
    const stepX = -ay * unit;
    const stepY = ax * unit;
    let wx = eye.x + ax * ahead - stepX * (w / 2);
    let wy = eye.y + ay * ahead - stepY * (w / 2);
    let wasIce = false;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const cx = Math.floor((wx + HALF_X) / CELL);
      const cy = Math.floor((wy + HALF_Y) / CELL);
      let r = sea[0];
      let g = sea[1];
      let b = sea[2];
      if (cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS) {
        const i = cy * COLS + cx;
        if (color[i * 4 + 3]) {
          r = color[i * 4];
          g = color[i * 4 + 1];
          b = color[i * 4 + 2];
          wasIce = false;
        } else {
          const j = (Math.floor(wy) & 255) * TILE_W + (Math.floor(wx) & 511);
          const left = melt - hold[i];
          const open = apart + (left > 160 ? 0 : (160 - left) * 0.32);
          if (left > 0 && gap[j] > open && (tone[j] >= gone || (left > 220 && broken < 0.05))) {
            const c = wasIce ? ICE[tone[j] & 3] : ICE[3];
            r = c[0];
            g = c[1];
            b = c[2];
            wasIce = true;
          } else {
            const glint = hash(cx, cy + Math.floor(t * 3)) > 0.965 ? 30 : 0;
            const shelf = wasIce ? 26 : 0;
            r += glint;
            g += glint + shelf;
            b += glint + shelf;
            wasIce = false;
          }
        }
      }
      out[o] = r * clear + haze[0] * mist;
      out[o + 1] = g * clear + haze[1] * mist;
      out[o + 2] = b * clear + haze[2] * mist;
      out[o + 3] = 255;
      wx += stepX;
      wy += stepY;
    }
  }
};

const HOLDERS = Object.values(ZONES)
  .map(zone => ({
    x: HEX * 1.5 * zone.hex.q,
    y: Math.sqrt(3) * HEX * (zone.hex.r + zone.hex.q / 2),
    holder: zone.controller,
  }))
  .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));

/** Lays the zones of the map over a view from straight above, from the pole outwards. shown runs 0 to 1. */
export const drawZones = (ctx: CanvasRenderingContext2D, w: number, h: number, up: number, shown: number, faction: FactionId): void => {
  const scale = (Math.max(w, h * 0.9) * 0.62) / up;
  HOLDERS.forEach((zone, i) => {
    const p = clamp(shown * 2 - i / HOLDERS.length, 0, 1);
    if (p <= 0) return;
    const color = factionColor(zone.holder);
    const mine = zone.holder === faction;
    const size = (HEX - 5) * scale * (0.7 + 0.3 * p);
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      const x = w / 2 + zone.x * scale + Math.cos(a) * size;
      const y = h / 2 + zone.y * scale + Math.sin(a) * size;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.globalAlpha = p * (mine ? 0.55 : zone.holder ? 0.26 : 0.08);
    ctx.fill();
    ctx.strokeStyle = mine ? '#ffffff' : color;
    ctx.globalAlpha = p * (mine ? 1 : 0.8);
    ctx.lineWidth = 1;
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
};
