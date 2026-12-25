import { clamp, easeOut, hash, lerp, makeCanvas, mix, rgb } from '../map/util';
import type { Rgb } from '../map/util';
import { FACTION_VISUALS } from '../../ui/factionVisuals';
import { TILE_W, iceSheet, wave } from './ice';
import { drawLamp, drawSmoke, snowfall } from './props';
import { BREAKER, SHIP_AT, SHIP_W, SHIP_WATER, shipSprite } from './ship';
import { makeSky } from './sky';
import type { Painter } from './stage';

/** Height of the eye over the ice, and its focal length, in picture units. */
const EYE = 43;
const FOCAL = 200;
/** Rows below the horizon where the ship sails. */
const LANE = 38;
/** Speed of the ship over the ice. */
const KNOTS = 9;
/** The moment shown when nothing may move: lights full, a patrol in the sky. */
export const STILL_AT = 9.4;

const HAZE = '#3a7288';
const ICE = ['#7fa9c6', '#8db6d0', '#9cc3da', '#afd1e3'];

const parse = (hex: string): Rgb => rgb(hex);

/** Jagged mountains and bergs along the horizon, as one strip that repeats. */
const ridge = (w: number, h: number, seed: number, dark: string, snow: string, steep: number): HTMLCanvasElement => {
  const canvas = makeCanvas(w, h);
  const c = canvas.getContext('2d')!;
  const heightAt = (x: number): number => {
    // Blending the two ends makes the strip join up.
    const f = x / w;
    const n = (v: number): number =>
      Math.abs(wave(v / 34 + seed) * 2 - 1) * 0.55 + wave(v / 13 + seed * 3) * 0.32 + wave(v / 4 + seed * 5) * 0.13;
    return Math.pow(lerp(n(x), n(x - w + 4000), f), steep) * h;
  };
  let last = heightAt(w - 1);
  for (let x = 0; x < w; x++) {
    const tall = Math.round(heightAt(x));
    const lit = tall < last;
    last = tall;
    for (let i = 0; i < tall; i++) {
      const v = i / Math.max(1, tall);
      const face = hash(Math.floor(x / 2 + v * 5), seed + Math.floor(i / 2)) * 0.25;
      c.fillStyle = v + face < 0.32 + tall / h * 0.35 ? mix(snow, dark, lit ? 0.12 + v * 0.3 : 0.5 + v * 0.3) : mix(dark, HAZE, v * 0.5);
      c.fillRect(x, h - tall + i, 1, 1);
    }
  }
  return canvas;
};

/** A flat-topped iceberg. */
const berg = (w: number, h: number, seed: number): HTMLCanvasElement => {
  const canvas = makeCanvas(w, h);
  const c = canvas.getContext('2d')!;
  for (let x = 0; x < w; x++) {
    const side = Math.min(x, w - 1 - x) / (w * 0.16);
    const tall = Math.round(h * clamp(side + 0.25, 0, 1) * (0.72 + 0.28 * wave(x / 7 + seed)));
    for (let i = 0; i < tall; i++) {
      const crack = hash(Math.floor(x / 3), seed + Math.floor(i / 5)) > 0.8;
      c.fillStyle = i < 2 ? '#d6ebf5' : crack ? '#3f7391' : x / w > 0.62 ? '#8fb9cf' : i / tall > 0.75 ? '#47809c' : '#6699b3';
      c.fillRect(x, h - tall + i, 1, 1);
    }
  }
  return canvas;
};

const BEAR = [
  '...........ww...',
  '..wwwwwwwwwwwww.',
  '.wwwwwwwwwwwkwwk',
  'wwwwwwwwwwwwwwww',
  'wwwwwwwwwwwwss..',
  'gwwwwwwwwwww....',
  'gwwwggggwwww....',
  '.www....gwww....',
  '.gww.....gww....',
  '.gsww....gsww...',
];
const CUB = ['......w..', '.wwwwwww.', 'wwwwwwkwk', 'wwwwwwws.', 'gww.gww..', 'gsw.gsw..'];

const grid = (rows: string[]): HTMLCanvasElement => {
  const fills: Record<string, string> = { w: '#f4f3ea', s: '#cfd0cb', g: '#a9b3bb', k: '#101826' };
  const canvas = makeCanvas(rows[0].length, rows.length);
  const c = canvas.getContext('2d')!;
  rows.forEach((row, y) => [...row].forEach((cell, x) => {
    if (!fills[cell]) return;
    c.fillStyle = fills[cell];
    c.fillRect(x, y, 1, 1);
  }));
  return canvas;
};

/** The opening picture: an icebreaker cutting a lane through the pack under the northern lights. */
export const makeTitleScene = (w: number, h: number): Painter => {
  const tall = h > w * 1.1;
  const horizon = Math.round(h * (tall ? (h < 380 ? 0.45 : 0.4) : 0.52));
  const depth = h - horizon;
  const middle = w / 2;
  const shipX = Math.round(tall ? w * 0.52 : w * 0.7) - SHIP_W / 2;
  const seaRow = horizon + LANE;

  const { gap, tone } = iceSheet();
  const sky = makeSky(w, horizon);
  const picture = new ImageData(w, h);
  const out = picture.data;
  const above = out.subarray(0, w * horizon * 4);
  const far = ridge(w * 2, Math.round(clamp(horizon * 0.2, 14, 30)), 5, '#1c4660', '#8fc0d2', 1.4);
  const hills = ridge(w * 2, Math.round(clamp(horizon * 0.11, 8, 16)), 19, '#12344c', '#b7dbe6', 1.8);
  const bergs = [berg(34, 11, 2), berg(58, 17, 9), berg(24, 8, 15), berg(42, 20, 22)];
  const ship = shipSprite(BREAKER);
  const bear = grid(BEAR);
  const cub = grid(CUB);
  const snow = snowfall(Math.round((w * h) / 1100));

  // Colours of the ice for every row: far rows drown in haze.
  const shades = Array.from({ length: depth }, (_, k) => {
    const mist = clamp(1.05 - k / 34, 0, 0.92);
    const dusk = 0.78 + 0.2 * clamp(k / 60, 0, 1) - 0.3 * clamp((k - 95) / 90, 0, 1);
    const shade = (hex: string): Rgb => {
      const c = parse(mix(hex, HAZE, mist));
      return [c[0] * dusk, c[1] * dusk, c[2] * dusk];
    };
    return { ice: ICE.map(shade), rim: shade('#dcf0f7'), face: shade('#2f6486'), foot: shade('#173f5e'), brash: shade('#c3dfec') };
  });
  const sunColumn = Float32Array.from({ length: w }, (_, x) => Math.exp(-Math.pow((x / w - 0.76) * 3, 2)));
  const face = new Int8Array(w);
  const solid = new Uint8Array(w);

  let frames = 0;

  const paintIce = (t: number, camera: number, bowX: number): void => {
    face.fill(0);
    solid.fill(0);
    for (let k = 0; k < depth; k++) {
      const y = horizon + k;
      const unit = EYE / (k + 2);
      const z = FOCAL * unit;
      const row = (Math.floor(z) & 255) * TILE_W;
      const fine = (Math.floor(z * 3.1) & 255) * TILE_W;
      const { ice, rim, face: front, foot, brash } = shades[k];
      const thick = 1 + Math.round(k / 26);
      // Closer plates have drifted further apart.
      const open = 3 + clamp((k - 14) * 0.22, 0, 14) + 3 * Math.sin(t * 0.35 + z * 0.02);
      const inLane = Math.abs(k - LANE);
      const mirror = Math.max(0, horizon - 1 - Math.round(k * 1.15));
      const ripple = Math.round(Math.sin(k * 0.9 + t * 2.1) * (1 + k * 0.03));
      const warm = 46 * Math.max(0, 1 - k / 46);
      const lane = inLane < 11;
      for (let x = 0; x < w; x++) {
        const wx = Math.floor(camera + (x - middle) * unit);
        const o = (y * w + x) * 4;
        const i = row + (wx & 511);
        const plate = tone[i];
        let kind = gap[i] > open && plate > 2 ? 1 : 0;
        if (lane && x < bowX - (k - LANE) * 0.7 && inLane < 6.5 + wave(wx * 0.11 + (k < LANE ? 50 : 0)) * 4) {
          // The broken lane: slush close behind the ship thickens again far astern.
          const small = gap[fine + (Math.floor((wx + t * 1.5) * 3.1) & 511)];
          kind = small > 34 + clamp((x - bowX + w * 0.9) * 0.12, 0, 26) ? 2 : 0;
        }
        if (kind > 0) {
          const c = solid[x] === 0 && k > 1 ? rim : kind === 2 ? brash : ice[plate & 3];
          const aurora = sky.glow[x] * 34;
          const sun = sunColumn[x] * warm;
          out[o] = c[0] + sun;
          out[o + 1] = c[1] + aurora + sun * 0.35;
          out[o + 2] = c[2] + aurora * 0.55;
          solid[x] = 1;
          face[x] = kind === 2 ? 1 : thick;
        } else if (face[x] > 0) {
          const c = face[x] > 1 || thick === 1 ? front : foot;
          out[o] = c[0];
          out[o + 1] = c[1];
          out[o + 2] = c[2];
          face[x]--;
          solid[x] = 0;
        } else {
          const from = (mirror * w + clamp(x + ripple, 0, w - 1)) * 4;
          const glint = (k * 7 + x * 3 + Math.floor(t * 5)) % 23 === 0 ? 14 : 0;
          out[o] = 5 + above[from] * 0.42 + glint;
          out[o + 1] = 16 + above[from + 1] * 0.42 + glint;
          out[o + 2] = 30 + above[from + 2] * 0.44 + glint;
          solid[x] = 0;
        }
        out[o + 3] = 255;
      }
    }
  };

  /** Now and then something crosses the far distance. */
  const patrol = (ctx: CanvasRenderingContext2D, t: number, shift: number): void => {
    const length = 13;
    const turn = Math.floor(t / length);
    const p = (t % length) / length;
    const powers = ['russia', 'usa', 'china', 'eu'] as const;
    const { color } = FACTION_VISUALS[powers[turn % powers.length]];
    const blink = t % 1 < 0.16;
    if (turn % 3 === 0) {
      // A patrol plane with its lights on
      const x = Math.round(lerp(w + 16, -16, p) - shift);
      const y = Math.round(horizon * 0.3 + Math.sin(p * 3) * 5);
      ctx.fillStyle = '#0a1322';
      ctx.fillRect(x - 5, y, 11, 2);
      ctx.fillRect(x + 4, y - 2, 2, 2);
      ctx.fillRect(x - 1, y + 1, 4, 2);
      ctx.fillStyle = color;
      ctx.fillRect(x - 6, y, 1, 1);
      if (blink) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 5, y - 3, 1, 1);
        ctx.globalAlpha = 0.3;
        ctx.fillRect(x + 4, y - 4, 3, 3);
        ctx.globalAlpha = 1;
      }
    } else if (turn % 3 === 1) {
      // Someone else's lights, under the edge of the world
      const x = Math.round(w * (0.2 + 0.7 * hash(turn, 4)) - shift);
      const power = Math.sin(p * Math.PI) * (0.8 + 0.2 * Math.sin(t * 7));
      for (let i = 5; i > 0; i--) {
        ctx.globalAlpha = power * 0.13;
        ctx.fillStyle = color;
        ctx.fillRect(x - i * 8, horizon - i * 3, i * 16, i * 3);
      }
      ctx.globalAlpha = 1;
    } else {
      // A warship on the horizon, sweeping its searchlight
      const x = Math.round(lerp(-20, w + 20, p) - shift);
      ctx.fillStyle = '#0a1c2e';
      ctx.fillRect(x - 9, horizon - 3, 18, 3);
      ctx.fillRect(x - 3, horizon - 6, 6, 3);
      ctx.fillRect(x, horizon - 10, 1, 4);
      ctx.fillStyle = color;
      ctx.fillRect(x - 2, horizon - 5, 1, 1);
      ctx.fillRect(x + 1, horizon - 5, 1, 1);
      const lean = Math.sin(t * 0.8) * 16;
      ctx.fillStyle = '#d9f0ff';
      for (let i = 1; i < 26; i++) {
        ctx.globalAlpha = 0.24 * (1 - i / 26);
        ctx.fillRect(Math.round(x + (lean * i) / 26), horizon - 10 - i, 1 + Math.floor(i / 7), 1);
      }
      ctx.globalAlpha = 1;
    }
  };

  const strip = (ctx: CanvasRenderingContext2D, image: HTMLCanvasElement, base: number, offset: number): void => {
    const x = -(((Math.round(offset) % image.width) + image.width) % image.width);
    ctx.drawImage(image, x, base - image.height);
    if (x + image.width < w) ctx.drawImage(image, x + image.width, base - image.height);
  };

  /** Fragments thrown up where the bow comes down on the ice. */
  const spray = (ctx: CanvasRenderingContext2D, t: number, x: number, y: number): void => {
    for (let i = 0; i < 26; i++) {
      const life = 0.7 + hash(i, 5) * 0.6;
      const age = (t + hash(i, 6) * 3) % life;
      const round = Math.floor((t + hash(i, 6) * 3) / life);
      const speed = 8 + hash(i, round) * 24;
      const px = x - 6 + age * speed * (hash(i, round + 9) > 0.35 ? 1 : -0.8);
      const py = y - age * (22 + hash(i, 7) * 22) + age * age * 62;
      if (py > y + 3) continue;
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#bfe3f2' : '#7fb4d0';
      ctx.fillRect(Math.round(px), Math.round(py), i % 5 === 0 ? 2 : 1, i % 7 === 0 ? 2 : 1);
    }
  };

  /** Cracks racing ahead of the ship. Each one grows, holds and is overrun. */
  const cracks = (ctx: CanvasRenderingContext2D, camera: number, x: number, y: number): void => {
    ctx.fillStyle = '#16405e';
    for (let n = 0; n < 4; n++) {
      const span = 46;
      const run = camera / span + n / 4;
      const seed = Math.floor(run) * 4 + n;
      const along = 1 - (run % 1);
      const reach = Math.min(1, (1 - along) * 2.4) * (24 + hash(seed, 2) * 26);
      let py = y - 1 + (hash(seed, 3) - 0.5) * 4;
      const slope = (hash(seed, 4) - 0.5) * 0.5;
      for (let i = 0; i < reach; i++) {
        py += slope + (hash(seed, 30 + (i >> 1)) - 0.5) * 0.9;
        ctx.fillRect(Math.round(x + along * 12 + i), Math.round(py), 1, 1);
      }
    }
  };

  return {
    draw(ctx, t, look) {
      const arrive = easeOut(clamp(t / 2.6, 0, 1));
      const lights = clamp(t / 1.1, 0, 1) * (0.88 + 0.12 * Math.sin(t * 0.5));
      const camera = t * KNOTS + look.x * 14;
      const x = Math.round(shipX - (1 - arrive) * 90 - look.x * 13);
      const ride = Math.sin(t * 1.3) * 0.9 + Math.max(0, Math.sin(t * 2.1)) * 0.9;
      const y = seaRow - SHIP_WATER + Math.round(ride);
      const bowX = x + SHIP_AT.bow;

      // The lights move slowly: every other frame is enough, and it is half the work.
      if (frames++ % 2 === 0) sky.paint(above, t, lights, look.x * 5);
      paintIce(t, camera, bowX);
      ctx.putImageData(picture, 0, 0);

      // A few stars that flicker
      for (let i = 0; i < 14; i++) {
        const power = Math.sin(t * (1.5 + hash(i, 61) * 2.5) + i);
        if (power < 0.35) continue;
        ctx.fillStyle = power > 0.85 ? '#ffffff' : '#a9cdea';
        ctx.fillRect(Math.floor(hash(i, 62) * w), Math.floor(hash(i, 63) * horizon * 0.6), 1, 1);
      }

      patrol(ctx, t, look.x * 2);
      strip(ctx, far, horizon + 1, t * 0.25 + look.x * 1.5 + 40);
      strip(ctx, hills, horizon + 2, t * 0.6 + look.x * 3 + 200);
      bergs.forEach((image, i) => {
        const lane = w + 160;
        const from = hash(i, 71) * lane + t * (0.9 + i * 0.35) + look.x * (3 + i);
        const bx = Math.round(lane - (from % lane) - 80);
        const by = horizon + 3 + i;
        ctx.drawImage(image, bx, by - image.height);
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#8fc3d8';
        for (let r = 0; r < 4; r++) ctx.fillRect(bx + 3 + r * 2 + Math.round(Math.sin(t * 2 + r)), by + r, image.width - 6 - r * 4, 1);
        ctx.globalAlpha = 1;
      });

      // The ship
      drawSmoke(ctx, t, x + SHIP_AT.funnel[0], y + SHIP_AT.funnel[1]);
      cracks(ctx, camera, bowX, seaRow);
      ctx.fillStyle = 'rgba(3, 12, 24, 0.5)';
      ctx.fillRect(x + 8, seaRow + 1, SHIP_W - 24, 3);
      // What lies under water stays out of the picture
      ctx.drawImage(ship, 0, 0, SHIP_W, seaRow + 3 - y, x, y, SHIP_W, seaRow + 3 - y);
      drawLamp(ctx, t, x + SHIP_AT.lamp[0], y + SHIP_AT.lamp[1], tall ? w * 0.5 : w * 0.26);
      if (t % 1.4 < 0.2) {
        ctx.fillStyle = '#ff6b61';
        ctx.fillRect(x + SHIP_AT.mast[0] - 1, y + SHIP_AT.mast[1] - 1, 2, 2);
      }
      ctx.fillStyle = '#e9eef2';
      const arm = Math.round(Math.abs(Math.cos(t * 2.2)) * 6);
      ctx.fillRect(x + SHIP_AT.mast[0] - arm, y + SHIP_AT.mast[1] + 9, arm * 2 + 1, 1);

      // Broken ice sliding along the hull hides where it meets the sea
      for (let i = 0; i < 30; i++) {
        const lane = SHIP_W - 8;
        const along = lane - ((camera * 1.02 + hash(i, 81) * lane) % lane);
        const bob = Math.round(Math.sin(t * 2.6 + i * 1.7) * 1.2);
        const size = 5 + Math.floor(hash(i, 82) * 9);
        const fx = Math.round(x + along - 3);
        const fy = seaRow + 2 + bob + (i % 3);
        ctx.fillStyle = '#2f6486';
        ctx.fillRect(fx, fy + 1, size, 2);
        ctx.fillStyle = i % 2 ? '#cfe6f1' : '#a9cde0';
        ctx.fillRect(fx, fy - 1, size, 2);
        ctx.fillRect(fx + 1, fy - 2, Math.max(1, size - 3), 1);
      }
      spray(ctx, t, bowX, seaRow);

      // Two who were here first, drifting by on a floe of their own
      const near = tall ? 62 : Math.min(depth - 26, 84);
      const lane = w + 260;
      const walk = tall ? w * 0.1 : w * 0.13;
      const fx = Math.round(w - walk - ((t * 5.5 + lane - 40) % lane) + (tall ? -w * 0.45 : 0) - look.x * 26);
      const loop = fx < -90 ? fx + lane : fx;
      const fy = horizon + near + Math.round(Math.sin(t * 0.9) * 1.4);
      for (let r = 0; r < 12; r++) {
        const inset = r < 6 ? Math.round((6 - r) * (6 - r) * 0.35) + Math.floor(hash(r, 91) * 3) : 0;
        ctx.fillStyle = r < 1 ? '#f2fafd' : r < 7 ? (r % 3 === 0 ? '#c5deeb' : '#d7eaf3') : r < 10 ? '#4c88a8' : '#1f4e6e';
        ctx.fillRect(loop + inset + (r > 9 ? 2 : 0), fy + r, 62 - inset * 2 - (r > 9 ? 4 : 0), 1);
      }
      const nod = t % 7 > 5.8 ? 1 : 0;
      ctx.drawImage(bear, loop + 16, fy - 7);
      ctx.drawImage(cub, loop + 37, fy - 2 + nod);

      snow(ctx, w, h, t, look.x);
    },
  };
};
