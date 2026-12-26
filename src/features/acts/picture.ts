// The picture behind each act, painted in code on a coarse grid: first ice, then cranes, then everyone at once.
import type { ActNumber } from '../../game/acts';
import { factionColor } from '../../ui/factionVisuals';
import { clamp, hash, lerp, makeCanvas, mix, rgb } from '../map/util';
import type { Rgb } from '../map/util';
import { BAYER, wave } from '../title/ice';
import { drawLamp, drawSmoke, snowfall } from '../title/props';
import { BREAKER, SHIP_AT, SHIP_H, SHIP_W, SHIP_WATER, shipSprite } from '../title/ship';
import type { ShipColors } from '../title/ship';
import { makeSky } from '../title/sky';
import type { Painter } from '../title/stage';

type Ctx = CanvasRenderingContext2D;
type Stops = [number, string][];

const box = (ctx: Ctx, x: number, y: number, w: number, h: number, fill: string): void => {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
};

const colorAt = (stops: [number, Rgb][], v: number): Rgb => {
  let i = 1;
  while (i < stops.length - 1 && stops[i][0] < v) i++;
  const [a, from] = stops[i - 1];
  const [b, to] = stops[i];
  const t = clamp((v - a) / (b - a), 0, 1);
  return [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t)];
};

/** A gradient in dithered bands, drawn once and kept. A sun is a disc cut into stripes by the haze. */
const backdrop = (w: number, h: number, stops: Stops, stars: number, sun?: { x: number; y: number; r: number; color: string }): HTMLCanvasElement => {
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  const picture = ctx.createImageData(canvas.width, canvas.height);
  const rgbStops = stops.map(([at, hex]): [number, Rgb] => [at, rgb(hex)]);
  const glow = sun && rgb(sun.color);
  for (let y = 0; y < h; y++) {
    const base = colorAt(rgbStops, y / h);
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const d = BAYER[(y & 3) * 4 + (x & 3)];
      let power = 0;
      if (sun) {
        const far = Math.hypot(x - sun.x, (y - sun.y) * 1.25);
        const stripe = y > sun.y - sun.r * 0.2 && (y - Math.round(sun.y)) % 5 === 0;
        power = far < sun.r && !stripe ? 1 : 0.6 * Math.exp(-far / (sun.r * 2.4));
      }
      for (let k = 0; k < 3; k++) picture.data[o + k] = Math.round(lerp(base[k], glow ? glow[k] : 0, glow ? power : 0) / 9 + d) * 9;
      picture.data[o + 3] = 255;
    }
  }
  ctx.putImageData(picture, 0, 0);
  for (let i = 0; i < stars; i++) {
    ctx.globalAlpha = 0.25 + hash(i, 4) * 0.6;
    box(ctx, hash(i, 1) * w, hash(i, 2) ** 1.6 * h * 0.7, 1, 1, '#eaf4ff');
  }
  return canvas;
};

/** A jagged coast with snow on its upper side. */
const coast = (ctx: Ctx, w: number, shore: number, tall: number, seed: number, rock: string, snow: string): void => {
  for (let x = 0; x < w; x++) {
    const high = Math.round((wave(x * 0.035 + seed) * 0.7 + wave(x * 0.13 + seed * 3) * 0.3) * tall);
    box(ctx, x, shore - high, 1, high, rock);
    const cap = Math.round(high * (0.25 + hash(x, seed) * 0.2));
    if (high > tall * 0.4) box(ctx, x, shore - high, 1, cap, snow);
  }
};

/** Water from the shore down: long moving streaks that get larger as they come closer. */
const water = (ctx: Ctx, t: number, w: number, h: number, shore: number, deep: string, light: string): void => {
  for (let y = shore; y < h; y++) {
    const near = (y - shore) / Math.max(1, h - shore);
    box(ctx, 0, y, w, 1, mix(mix(light, deep, 0.55), deep, Math.min(1, near * 1.6)));
  }
  for (let i = 0; i < 130; i++) {
    const near = hash(i, 51) ** 1.5;
    const y = shore + 1 + near * (h - shore - 1);
    const x = (((hash(i, 52) * (w + 60) + t * (3 + near * 9)) % (w + 60)) + w + 60) % (w + 60) - 30;
    ctx.globalAlpha = 0.16 + 0.34 * Math.abs(Math.sin(t * 0.8 + i));
    box(ctx, x, y, 3 + near * 18, 1, light);
  }
  ctx.globalAlpha = 1;
};

const ship = (ctx: Ctx, t: number, x: number, y: number, colors: ShipColors, left: boolean, lamp: number): void => {
  const bob = Math.round(Math.sin(t * 1.1 + x) * 0.8);
  ctx.save();
  // Bow to the right on the sprite; a ship from the right is its mirror.
  ctx.translate(Math.round(x), y - SHIP_WATER + bob);
  if (left) ctx.scale(-1, 1);
  drawSmoke(ctx, t, SHIP_AT.funnel[0] - SHIP_W / 2, SHIP_AT.funnel[1]);
  ctx.drawImage(shipSprite(colors), 0, 0, SHIP_W, SHIP_WATER + 2, -SHIP_W / 2, 0, SHIP_W, SHIP_WATER + 2);
  if (lamp > 0) drawLamp(ctx, t + (left ? 4 : 0), SHIP_AT.lamp[0] - SHIP_W / 2, SHIP_AT.lamp[1], lamp);
  ctx.restore();
  for (let i = 0; i < 26; i++) {
    const n = wave(i * 0.5 + t * 2.6);
    if (n > 0.35) box(ctx, x - SHIP_W / 2 + 4 + i * 4, y + bob + (n > 0.7 ? 0 : 1), 4, 1, '#d8ecf6');
  }
};

// --- Act I: the ice comes apart, and one ship goes in ---

const firstIce = (w: number, h: number): Painter => {
  const shore = Math.round(h * 0.47);
  const sunX = Math.round(w * 0.7);
  const sky = backdrop(w, shore, [[0, '#16305c'], [0.45, '#3f6d99'], [0.78, '#e79f7c'], [1, '#ffd9a0']], 30,
    { x: sunX, y: shore - 5, r: Math.round(clamp(w * 0.075, 14, 30)), color: '#fff2c0' });
  const floes = Array.from({ length: 34 }, (_, i) => {
    const near = i / 33;
    return { near, y: shore + 3 + near ** 1.35 * (h - shore), x: hash(i, 61), wide: (12 + hash(i, 62) * 30) * (0.45 + near * 1.8), side: hash(i, 61) < 0.5 ? -1 : 1 };
  });
  const falling = snowfall(26);
  return {
    draw(ctx, t) {
      ctx.drawImage(sky, 0, 0);
      coast(ctx, w, shore, h * 0.13, 4, '#4a6080', '#f6dcc6');
      water(ctx, t, w, h, shore, '#0d2d4c', '#8fc3d6');
      // The sun lies on the water.
      for (let y = shore + 1; y < h; y += 2) {
        const wide = 3 + wave(y * 0.6 + t * 1.6) * (8 + (y - shore) * 0.34);
        ctx.globalAlpha = 0.6 * (1 - (y - shore) / (h - shore));
        box(ctx, sunX - wide, y, wide * 2, 1, '#ffe3a6');
      }
      ctx.globalAlpha = 1;
      const open = t * 1.7;
      const back = floes.filter(f => f.y < shore + (h - shore) * 0.2);
      const front = floes.filter(f => f.y >= shore + (h - shore) * 0.2);
      const drawFloe = ({ near, y, x, wide, side }: (typeof floes)[number]): void => {
        // They drift away from the lane in the middle.
        const at = x * w + side * (open * (1 + near * 3) + near * w * 0.12);
        const thick = Math.max(1, Math.round(1 + near * 5));
        const bob = Math.round(Math.sin(t * 0.9 + x * 20) * near);
        box(ctx, at - wide / 2, y + bob, wide, thick, '#f4fbff');
        box(ctx, at - wide / 2 + 2, y + bob - 1, wide - 5, 1, '#ffffff');
        box(ctx, at - wide / 2 + 1, y + bob + thick, wide - 2, Math.max(1, thick * 0.7), '#86b4d0');
      };
      back.forEach(drawFloe);
      ship(ctx, t, w * 0.3 + t * 5, shore + Math.round((h - shore) * 0.2), BREAKER, false, 0);
      front.forEach(drawFloe);
      falling(ctx, w, h, t, 0);
    },
  };
};

// --- Act II: a harbour at night, half of it still a plan ---

const FLAGS = (['usa', 'russia', 'china', 'eu'] as const).map(id => factionColor(id));

const crane = (ctx: Ctx, t: number, x: number, ground: number, tall: number, color: string, turn: number, phase: number): void => {
  const dark = '#0b1524';
  const steel = '#dfa540';
  const top = ground - tall;
  for (let y = 0; y < tall; y += 6) {
    box(ctx, x - 3, top + y, 1, 6, steel);
    box(ctx, x + 3, top + y, 1, 6, steel);
    for (let i = 0; i < 6; i++) box(ctx, x - 3 + (y % 12 ? 6 - i : i), top + y + i, 1, 1, '#a8742a');
  }
  const arm = Math.round(tall * 0.72);
  const back = Math.round(tall * 0.24);
  box(ctx, turn > 0 ? x - back : x - arm, top - 3, arm + back, 2, steel);
  box(ctx, turn > 0 ? x - back : x + back - 7, top - 1, 7, 6, dark);
  box(ctx, x - 1, top - 14, 2, 12, steel);
  for (let i = 0; i < arm; i += 2) box(ctx, x + turn * i, top - 14 + (i / arm) * 11, 1, 1, '#8d6a35');
  box(ctx, x - 3, top + 1, 7, 6, '#e8eef4');
  box(ctx, x - 2, top + 2, 5, 2, '#ffd98c');
  // The load goes out and down, and comes back empty.
  const swing = Math.sin(t * 0.55 + phase);
  const trolley = x + turn * (arm * (0.55 + swing * 0.3));
  const drop = tall * (0.36 + 0.22 * Math.cos(t * 0.55 + phase));
  box(ctx, trolley, top - 1, 1, drop, '#93a7bb');
  box(ctx, trolley - 6, top + drop, 13, 5, color);
  box(ctx, trolley - 6, top + drop, 13, 1, mix(color, '#ffffff', 0.45));
  // Everyone's own flag, on everyone's own crane.
  for (let i = 0; i < 11; i++) box(ctx, x + 1 + i, top - 21 + Math.round(Math.sin(t * 5 + i * 0.7 + phase)), 1, 6, i % 11 < 2 ? mix(color, '#ffffff', 0.3) : color);
  box(ctx, x, top - 22, 1, 9, '#e8eef4');
  if ((t + phase) % 1.4 < 0.5) box(ctx, x, top - 23, 1, 1, '#ff6b61');
};

const harbour = (w: number, h: number): Painter => {
  const shore = Math.round(h * 0.52);
  const sky = makeSky(w, shore);
  const picture = new ImageData(w, shore);
  const falling = snowfall(60);
  const count = w > 300 ? 4 : w > 220 ? 3 : 2;
  const cranes = Array.from({ length: count }, (_, i) => ({
    x: Math.round(w * ((i + 0.62) / (count + 0.2))), tall: Math.round(shore * (0.42 + hash(i, 71) * 0.2)), turn: i % 2 ? -1 : 1, phase: i * 1.9, color: FLAGS[i],
  }));
  return {
    draw(ctx, t) {
      sky.paint(picture.data, t, 0.75, 0);
      ctx.putImageData(picture, 0, 0);
      coast(ctx, w, shore, h * 0.17, 11, '#122844', '#52799a');
      water(ctx, t, w, h, shore, '#071627', '#2d5f7c');
      // The quay
      box(ctx, 0, shore - 4, w, 8, '#27384d');
      box(ctx, 0, shore - 4, w, 1, '#7f97ad');
      for (let x = 4; x < w; x += 14) box(ctx, x, shore + 4, 3, 7, '#17263a');
      // A hall with half a roof, and lamps where the rest will be.
      const hall = Math.round(w * 0.4);
      for (let i = 0; i < 9; i++) {
        const x = hall - 45 + i * 11;
        const tall = 14 + Math.round(Math.sin((i / 8) * Math.PI) * 13);
        box(ctx, x, shore - 4 - tall, 2, tall, '#8fa3b7');
        if (i < 5) {
          box(ctx, x, shore - 4 - tall, 11, tall, '#33485f');
          box(ctx, x, shore - 4 - tall, 11, 2, '#c8d6e2');
          box(ctx, x + 3, shore - 13, 5, 4, hash(i, 72) > 0.25 ? '#ffd58a' : '#40566f');
        }
      }
      cranes.forEach(c => crane(ctx, t, c.x, shore - 4, c.tall, c.color, c.turn, c.phase));
      // Welding
      [hall + 12, cranes[count - 1].x - 15].forEach((x, k) => {
        if (wave(t * 5 + k * 31) < 0.42) return;
        const y = shore - 21 + k * 7;
        box(ctx, x - 1, y - 1, 3, 3, '#e8fbff');
        for (let i = 0; i < 12; i++) {
          const age = (t * 1.7 + hash(i, 73 + k)) % 1;
          ctx.globalAlpha = 1 - age;
          box(ctx, x + (hash(i, 74) - 0.5) * 34 * age, y - 7 * age + 22 * age * age, 1, 1, i % 3 ? '#ffd45e' : '#ffffff');
        }
        ctx.globalAlpha = 1;
      });
      // Lamps on the water
      for (let x = 10; x < w; x += 24) {
        box(ctx, x, shore - 9, 1, 5, '#5e7389');
        box(ctx, x - 1, shore - 10, 3, 2, '#ffe4a8');
        for (let i = 0; i < 12; i++) {
          if (wave(i * 0.9 + x + t * 2) < 0.4) continue;
          ctx.globalAlpha = 0.5 * (1 - i / 12);
          box(ctx, x - 1, shore + 9 + i * 2, 3, 1, '#ffd58a');
        }
        ctx.globalAlpha = 1;
      }
      falling(ctx, w, h, t, 0);
    },
  };
};

// --- Act III: every fleet on the same water ---

const fleet = (color: string): ShipColors => ({ hull: '#141a29', stripe: color, house: mix(color, '#1a2233', 0.25), bridge: '#dfe5ea' });

const lastWater = (w: number, h: number, flashes: boolean): Painter => {
  const shore = Math.round(h * 0.45);
  const sky = backdrop(w, shore, [[0, '#170d26'], [0.4, '#4d1a3b'], [0.75, '#b33b38'], [1, '#ff9a4d']], 40,
    { x: w / 2, y: shore + 3, r: Math.round(clamp(w * 0.1, 18, 40)), color: '#ffd27a' });
  const falling = snowfall(80);
  const wide = w > 300;
  const small = FLAGS.map(color => {
    // Half the size, for the ships at the back.
    const c = makeCanvas(SHIP_W / 2, SHIP_H / 2);
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(shipSprite(fleet(color)), 0, 0, SHIP_W, SHIP_H, 0, 0, SHIP_W / 2, SHIP_H / 2);
    return c;
  });
  return {
    draw(ctx, t) {
      ctx.drawImage(sky, 0, 0);
      // Low cloud, lit from below, and lightning in it.
      const flash = flashes && wave(Math.floor(t * 8) * 1.7) > 0.93;
      for (let i = 0; i < 26; i++) {
        const x = ((hash(i, 81) * (w + 90) - t * (2 + hash(i, 83) * 4)) % (w + 90) + w + 90) % (w + 90) - 70;
        const y = hash(i, 82) * shore * 0.42;
        const long = 26 + hash(i, 84) * 64;
        ctx.globalAlpha = 0.75;
        box(ctx, x, y, long, 4, flash ? '#8f7f9c' : '#2a1430');
        box(ctx, x + 5, y + 4, long - 12, 1, '#a63b45');
      }
      ctx.globalAlpha = 1;
      water(ctx, t, w, h, shore, '#1a0f22', '#c65a48');
      const mid = Math.round(w / 2);
      // The buoy that everyone wants.
      const buoy = shore + Math.round((h - shore) * 0.13);
      const beat = (t * 1.2) % 1;
      ctx.globalAlpha = 0.6 * (1 - beat);
      for (let a = 0; a < 40; a++) box(ctx, mid + Math.cos(a * 0.157) * beat * 54, buoy + Math.sin(a * 0.157) * beat * 11, 2, 1, '#ffe9b0');
      ctx.globalAlpha = 1;
      const drawSmall = (i: number, x: number, y: number, left: boolean): void => {
        const from = Math.round(SHIP_WATER / 2);
        ctx.save();
        ctx.translate(Math.round(x), y - from + Math.round(Math.sin(t * 1.3 + i) * 0.7));
        if (left) ctx.scale(-1, 1);
        ctx.drawImage(small[i], 0, 0, SHIP_W / 2, from + 1, -SHIP_W / 4, 0, SHIP_W / 2, from + 1);
        drawLamp(ctx, t + i * 2, SHIP_AT.lamp[0] / 2 - SHIP_W / 4, SHIP_AT.lamp[1] / 2, 60);
        ctx.restore();
      };
      const creep = Math.min(t * 3, 16);
      drawSmall(1, mid - w * 0.3 + creep, shore + 6, false);
      drawSmall(2, mid + w * 0.3 - creep, shore + 7, true);
      box(ctx, mid - 5, buoy - 3, 11, 5, '#e8434b');
      box(ctx, mid - 5, buoy - 3, 11, 1, '#ff9f8f');
      box(ctx, mid, buoy - 17, 1, 14, '#f4e6d4');
      box(ctx, mid - 3, buoy - 8, 7, 1, '#f4e6d4');
      box(ctx, mid - 1, buoy - 19, 3, 3, beat < 0.3 ? '#ffffff' : '#ffb347');
      const front = shore + Math.round((h - shore) * 0.34);
      const reach = wide ? 0.36 : 0.52;
      ship(ctx, t, mid - w * reach + creep * 1.4, front, fleet(FLAGS[0]), false, 100);
      ship(ctx, t + 9, mid + w * reach - creep * 1.4, front + 3, fleet(FLAGS[3]), true, 100);
      falling(ctx, w, h, t * 1.8, 0);
      if (flash) {
        ctx.globalAlpha = 0.1;
        box(ctx, 0, 0, w, shore, '#ffffff');
        ctx.globalAlpha = 1;
      }
    },
  };
};

const PICTURES: Record<ActNumber, (w: number, h: number, flashes: boolean) => Painter> = { 1: firstIce, 2: harbour, 3: lastWater };

/** Without flashes the last act keeps its clouds and loses the lightning in them. */
export const makeActPicture = (act: ActNumber, flashes = true) => (w: number, h: number): Painter => PICTURES[act](w, h, flashes);
