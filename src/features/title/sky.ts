import { clamp, lerp, rgb } from '../map/util';
import type { Rgb } from '../map/util';
import { hash } from '../map/util';
import { BAYER, wave } from './ice';

/** Colours of the night, top to horizon. */
const NIGHT: [number, Rgb][] = [
  [0, rgb('#040a1c')], [0.38, rgb('#08173a')], [0.68, rgb('#103a5c')], [0.88, rgb('#256a82')], [1, rgb('#4f97a0')],
];

export interface SkyLook {
  /** Two colours of the northern lights, low edge and top. */
  low: Rgb;
  high: Rgb;
  /** The sun just under the horizon: where, from 0 to 1, and its colour. */
  sunAt: number;
  sun: Rgb;
}

export const POLAR_SKY: SkyLook = { low: rgb('#3dffb0'), high: rgb('#7a5cff'), sunAt: 0.76, sun: rgb('#ff8f5a') };

const at = (stops: [number, Rgb][], v: number): Rgb => {
  let i = 1;
  while (i < stops.length - 1 && stops[i][0] < v) i++;
  const [a, from] = stops[i - 1];
  const [b, to] = stops[i];
  const t = clamp((v - a) / (b - a), 0, 1);
  return [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t)];
};

/** Rounds to coarse steps, with a dither between them. */
export const band = (v: number, dither: number): number => Math.round(v / 10 + dither) * 10;

export interface Sky {
  /** Writes the sky into the top rows of a picture. strength fades the lights, 0 to 1. */
  paint(out: Uint8ClampedArray, t: number, strength: number, shift: number): void;
  /** How bright the lights stand over each column, 0 to 1. The ice below picks this up. */
  glow: Float32Array;
}

/** A dusk sky with stars and moving curtains of light, w by h pixels. */
export const makeSky = (w: number, h: number, look: SkyLook = POLAR_SKY): Sky => {
  const base = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const c = at(NIGHT, v);
    const low = Math.pow(v, 7);
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const d = BAYER[(y & 3) * 4 + (x & 3)];
      const near = Math.exp(-Math.pow((x / w - look.sunAt) * 2.6, 2)) * low * 0.85;
      for (let k = 0; k < 3; k++) base[o + k] = band(lerp(c[k], look.sun[k], near), d);
      base[o + 3] = 255;
    }
  }
  const stars = Math.round((w * h) / 260);
  for (let i = 0; i < stars; i++) {
    const x = Math.floor(hash(i, 1) * w);
    const y = Math.floor(Math.pow(hash(i, 2), 1.5) * h * 0.82);
    const o = (y * w + x) * 4;
    const b = 70 + hash(i, 4) * 150;
    base[o] = Math.max(base[o], b * 0.9);
    base[o + 1] = Math.max(base[o + 1], b * 0.95);
    base[o + 2] = Math.max(base[o + 2], b);
  }

  const glow = new Float32Array(w);
  const curtains = [
    { foot: 0.72, tall: 0.62, drift: 0.05, wide: 190, power: 1, seed: 3 },
    { foot: 0.52, tall: 0.5, drift: -0.035, wide: 140, power: 0.75, seed: 41 },
    { foot: 0.84, tall: 0.34, drift: 0.075, wide: 90, power: 0.5, seed: 87 },
  ];

  const paint = (out: Uint8ClampedArray, t: number, strength: number, shift: number): void => {
    out.set(base);
    glow.fill(0);
    if (strength <= 0) return;
    for (const c of curtains) {
      for (let x = 0; x < w; x++) {
        const u = (x + shift) / c.wide + c.seed + t * c.drift;
        const body = clamp(wave(u * 1.7) * 1.7 - 0.42, 0, 1);
        if (body <= 0) continue;
        const rays = 0.45 + 0.55 * wave((x + shift) * 0.31 + c.seed * 7 + t * 0.9 * Math.sign(c.drift));
        const power = body * rays * c.power * strength;
        const foot = h * c.foot + (wave(u * 2.3 + 9) - 0.5) * h * 0.3 + Math.sin(u * 9 + t * 0.4) * h * 0.02;
        const tall = h * c.tall * (0.55 + 0.6 * wave(u * 4.1 + 50));
        glow[x] += power * 0.6;
        const top = Math.max(0, Math.floor(foot - tall));
        const end = Math.min(h, Math.ceil(foot + 5));
        for (let y = top; y < end; y++) {
          const up = (foot - y) / tall;
          // A sharp lower edge, then a long fade upwards.
          const a = up < 0 ? 1 + ((foot - y) / 5) : (1 - up) * (1 - up);
          const raw = a * power * 1.15 + BAYER[(y & 3) * 4 + (x & 3)] * 0.14;
          if (raw < 0.07) continue;
          const s = Math.round(raw * 8) / 8;
          const m = clamp(up * 1.25, 0, 1);
          const o = (y * w + x) * 4;
          out[o] += (look.low[0] + (look.high[0] - look.low[0]) * m) * s * 0.72;
          out[o + 1] += (look.low[1] + (look.high[1] - look.low[1]) * m) * s * 0.72;
          out[o + 2] += (look.low[2] + (look.high[2] - look.low[2]) * m) * s * 0.72;
        }
      }
    }
  };

  return { paint, glow };
};
