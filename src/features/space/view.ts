// The Arctic from far above: the globe with the Pole in the middle, the footprint of each power and its satellites on their way across.
import { ZONES } from '../../data/zones';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import { hexToWorld } from '../map/geometry';
import { paintLandMask } from '../map/land';
import { TAU, clamp, hash, lerp, makeCanvas, mix, rgb } from '../map/util';
import type { Rgb } from '../map/util';
import { BAYER, wave } from '../title/ice';
import type { Painter } from '../title/stage';

export interface PowerSky {
  id: FactionId;
  tier: number;
  spares: number;
  covered: readonly string[];
  jammed: readonly string[];
}

/** World units from the Pole to the rim of the globe. */
const RIM = 1180;
/** How far a footprint reaches on the board, by the zones it covers from the Pole. */
const FOOT = [0, 262, 432, 606, 790];

const OCEAN: [Rgb, Rgb] = [rgb('#12395c'), rgb('#040c1c')];
const LAND: Record<'main' | 'high' | 'cap', Rgb> = { main: rgb('#3e5a4c'), high: rgb('#7d8f96'), cap: rgb('#cfe2ec') };
const ICE = rgb('#b9d8e8');
const SPACE_DARK = rgb('#03060f');

/** Everything that stays: stars, the globe with its land and ice, and the thin blue air around it. */
const paintGround = (w: number, h: number, cx: number, cy: number, r: number): HTMLCanvasElement => {
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  const mask = makeCanvas(w, h);
  const m = mask.getContext('2d')!;
  m.setTransform(r / RIM, 0, 0, r / RIM, cx, cy);
  paintLandMask(m);
  const land = m.getImageData(0, 0, w, h).data;
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    const d = Math.hypot(x - cx, y - cy) / r;
    const dither = BAYER[(y & 3) * 4 + (x & 3)];
    let c: Rgb = SPACE_DARK;
    if (d < 1) {
      const near = 1 - d;
      c = [0, 1, 2].map(k => lerp(OCEAN[1][k], OCEAN[0][k], clamp(near * 1.6, 0, 1))) as Rgb;
      const edge = 0.24 + (wave(Math.atan2(y - cy, x - cx) * 3.1 + 7) - 0.5) * 0.09 + (hash(x >> 1, y >> 1) - 0.5) * 0.03;
      if (d < edge) c = hash(x, y) > 0.93 ? rgb('#8fb9d0') : ICE;
      if (land[o + 3] > 120) c = land[o] > 120 ? LAND.main : land[o + 1] > 120 ? LAND.high : LAND.cap;
      // The sun stands to the left, and the globe turns away from it.
      const light = clamp(0.5 + near * 0.75 - ((x - cx) / r) * 0.32, 0.16, 1);
      c = c.map(v => Math.round((v * light) / 9 + dither) * 9) as Rgb;
    } else if (d < 1.05) {
      const a = 1 - (d - 1) / 0.05;
      c = [lerp(SPACE_DARK[0], 60, a * 0.7), lerp(SPACE_DARK[1], 140, a * 0.7), lerp(SPACE_DARK[2], 210, a * 0.7)];
    } else if (hash(x * 3 + 1, y * 7 + 5) > 0.992) {
      const b = 90 + hash(x, y + 90) * 150;
      c = [b * 0.9, b * 0.95, b];
    }
    for (let k = 0; k < 3; k++) image.data[o + k] = c[k];
    image.data[o + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
};

const dots = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, t: number, bold: boolean): void => {
  ctx.fillStyle = color;
  const n = Math.max(12, Math.round((TAU * r) / (bold ? 4 : 6)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + t * 0.04;
    ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), bold ? 2 : 1, bold ? 2 : 1);
  }
};

/** A body and two solar panels. They turn with the way it flies. */
const satellite = (ctx: CanvasRenderingContext2D, x: number, y: number, along: boolean, color: string, big: boolean): void => {
  const [px, py] = [Math.round(x), Math.round(y)];
  const n = big ? 2 : 1;
  ctx.fillStyle = mix(color, '#9fd0ff', 0.25);
  if (along) {
    ctx.fillRect(px - 2 * n, py, n + 1, n);
    ctx.fillRect(px + n, py, n + 1, n);
  } else {
    ctx.fillRect(px, py - 2 * n, n, n + 1);
    ctx.fillRect(px, py + n, n, n + 1);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px, py, n, n);
};

/** Seconds that one satellite needs for its orbit. The real ones take an hour and a half and are not paid by the minute. */
const ORBIT_S = 17;

/** The picture of the panel. The chosen power stands out, the others keep a thin ring and faint satellites. */
export const skyView = (powers: readonly PowerSky[], chosen: FactionId) => (w: number, h: number): Painter => {
  const [cx, cy] = [w / 2, h / 2];
  const r = Math.min(h * 0.72, w * 0.62);
  const k = r / RIM;
  const ground = paintGround(w, h, cx, cy, r);
  const at = (id: string): [number, number] => {
    const p = hexToWorld(ZONES[id].hex);
    return [cx + p.x * k, cy + p.y * k];
  };
  const main = powers.find(p => p.id === chosen);
  const order = [...powers.filter(p => p.id !== chosen), ...(main ? [main] : [])];
  return {
    draw(ctx, t) {
      ctx.drawImage(ground, 0, 0);
      for (const p of order) {
        if (p.tier === 0) continue;
        const bold = p.id === chosen;
        const color = factionColor(p.id);
        const reach = FOOT[p.tier] * k;
        if (bold) {
          ctx.globalAlpha = 0.2 + Math.sin(t * 1.4) * 0.03;
          ctx.fillStyle = color;
          for (let dy = -Math.floor(reach); dy <= reach; dy++) {
            const half = Math.round(Math.sqrt(reach * reach - dy * dy));
            ctx.fillRect(Math.round(cx) - half, Math.round(cy + dy), half * 2, 1);
          }
          ctx.globalAlpha = 1;
        }
        ctx.globalAlpha = bold ? 1 : 0.5;
        // Rings of the same size would hide each other.
        dots(ctx, cx, cy, reach + (bold ? 0 : 2 + powers.indexOf(p) * 2), color, bold ? t : -t, bold);
        ctx.globalAlpha = 1;
      }
      for (const id of Object.keys(ZONES)) {
        const [x, y] = at(id);
        const jammed = main?.jammed.includes(id);
        const lit = main?.covered.includes(id);
        ctx.fillStyle = lit ? '#ffffff' : jammed ? '#ff6b61' : '#5b7894';
        ctx.fillRect(Math.round(x) - (lit ? 1 : 0), Math.round(y) - (lit ? 1 : 0), lit ? 2 : 1, lit ? 2 : 1);
        if (!jammed) continue;
        // Snow on the screen, the kind that is not weather
        const beat = Math.floor(t * 9);
        for (let i = 0; i < 26; i++) {
          const a = hash(i, beat) * TAU;
          const d = Math.sqrt(hash(i, beat + 50)) * 78 * k;
          ctx.fillStyle = hash(i, beat + 9) > 0.5 ? '#ff6b61' : '#f4e6e4';
          ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 2, 1);
        }
      }
      for (const p of order) {
        const color = factionColor(p.id);
        const bold = p.id === chosen;
        const seat = powers.indexOf(p);
        const count = p.tier * 4 + p.spares * 3;
        for (let i = 0; i < count; i++) {
          // Three planes for each power, all of them over the Pole.
          const plane = ((seat + (i % 3) * powers.length) / (powers.length * 3)) * Math.PI + t * 0.012;
          const phase = (i / count) * TAU + seat + (t / ORBIT_S) * TAU;
          // The other half of the orbit is behind the globe.
          if (Math.cos(phase) < -0.25) continue;
          const s = Math.sin(phase) * r * 1.09;
          const [dx, dy] = [Math.cos(plane), Math.sin(plane)];
          const side = (hash(i, seat) - 0.5) * r * 0.1;
          const x = cx + dx * s - dy * side;
          const y = cy + dy * s + dx * side;
          const way = Math.sign(Math.cos(phase)) || 1;
          ctx.fillStyle = color;
          for (let q = 1; q <= (bold ? 7 : 3); q++) {
            ctx.globalAlpha = (bold ? 0.6 : 0.3) * (1 - q / 8);
            ctx.fillRect(Math.round(x - dx * way * q * 2), Math.round(y - dy * way * q * 2), 1, 1);
          }
          ctx.globalAlpha = bold ? 1 : 0.6;
          satellite(ctx, x, y, Math.abs(dy) > Math.abs(dx), color, bold && h > 120);
        }
        ctx.globalAlpha = 1;
      }
    },
  };
};
