import { easeIn, easeOut, hash, lerp, mix, span } from '../../map/util';
import { backdrop, box, halo, person, veil, zoomed } from '../../ending/kit';
import type { Ctx } from '../../ending/kit';
import { bust, coatOf, sizeFor, telephone } from '../paint';
import { gust, hiss, ring, thud, tone, tune } from '../sounds';
import type { SceneDef } from '../types';

const CUT = 2;

/** A round door a metre thick, rolling shut on the last of the daylight. */
const door = (w: number, h: number): ((ctx: Ctx, t: number) => void) => {
  const wall = backdrop(w, h, [[0, '#1a1f2a'], [0.6, '#39414f'], [1, '#12151d']]);
  const day = backdrop(w, h, [[0, '#7fb8dc'], [0.55, '#e4f2f9'], [0.56, '#ffffff'], [1, '#c8dfec']]);
  const r = Math.round(Math.min(w * 0.36, h * 0.28));
  const cx = Math.round(w / 2);
  const cy = Math.round(h * 0.4);
  const n = sizeFor(w, h, 120, 110);
  const disc = (ctx: Ctx, x: number, q: number, fill: string): void => {
    for (let dy = -q; dy <= q; dy++) box(ctx, x - Math.sqrt(q * q - dy * dy), cy + dy, Math.sqrt(q * q - dy * dy) * 2, 1, fill);
  };
  return (ctx, t) => {
    ctx.drawImage(wall, 0, 0);
    for (let i = 0; i < 7; i++) box(ctx, 0, h * (0.06 + i * 0.13), w, 1, '#20262f');
    disc(ctx, cx, r + 8, '#0c0f15');
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      box(ctx, cx + Math.cos(a) * (r + 5) - 1, cy + Math.sin(a) * (r + 5) - 1, 3, 3, i % 2 ? '#e0b13a' : '#1a1d24');
    }
    const shut = easeIn(span(t, 0, 1.5));
    const x = Math.round(lerp(cx + r * 1.5, cx, shut));
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(day, 0, 0);
    // The last one in has gone back for the coffee.
    const run = span(t, 0.1, 1.05);
    zoomed(ctx, n, lerp(cx - r * 0.9, cx - r * 0.15, run), cy + r * 0.62 - (Math.floor(t * 9) % 2) * n, () => {
      person(ctx, 0, 0, { coat: '#3b4d6b' });
      box(ctx, 5, -7, 2, 2, '#f4f6f8');
    });
    disc(ctx, x, r, '#56606f');
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    disc(ctx, x, Math.round(r * 0.94), '#6d7888');
    disc(ctx, x, Math.round(r * 0.78), '#5a6473');
    for (let i = 0; i < 3; i++) {
      const a = t * 1.7 * (1 - shut) + (i / 3) * Math.PI;
      for (let k = -r * 0.5; k < r * 0.5; k++) box(ctx, x + Math.cos(a) * k - n / 2, cy + Math.sin(a) * k - n / 2, n, n, '#aab4c2');
    }
    disc(ctx, x, Math.round(r * 0.13), '#d8453b');
    ctx.restore();
    if (t > 1.5) {
      const puff = span(t, 1.5, 2);
      ctx.globalAlpha = 0.6 * (1 - puff);
      for (let i = 0; i < 26; i++) {
        const a = hash(i, 4) * Math.PI * 2;
        const q = r + 6 + puff * 22 * hash(i, 5);
        box(ctx, cx + Math.cos(a) * q, cy + Math.sin(a) * q, 3, 2, '#cfd6de');
      }
      ctx.globalAlpha = 1;
    }
  };
};

/** The room behind it. The telephone rings, and everyone near it has found something else to look at. */
const room = (w: number, h: number, level: 3 | 2 | 1, coat: string): ((ctx: Ctx, t: number) => void) => {
  const table = Math.round(h * 0.52);
  const wall = backdrop(w, table, [[0, '#0c1016'], [1, '#2b333c']]);
  const wood = backdrop(w, h - table, [[0, '#4c5a63'], [0.12, '#36424b'], [1, '#0b0f14']]);
  const n = Math.max(2, sizeFor(w, h, 110, 92));
  const cx = Math.round(w / 2);
  const pairs = Math.max(1, Math.floor((w / 2 - 22 * n) / (15 * n)) + 1);
  return (ctx, t) => {
    ctx.drawImage(wall, 0, 0);
    for (let i = 0; i < w / 40; i++) box(ctx, i * 40 + 8, 0, 2, table, '#171d25');
    // Five lamps on the wall. The last one has just come on.
    const lit = 6 - level;
    const lamp = 4 * n;
    for (let i = 0; i < 5; i++) {
      const x = cx + (i - 2) * lamp * 1.9;
      const y = Math.round(table - 44 * n);
      const on = i < lit - 1 || (i === lit - 1 && t >= 0.6);
      const color = ['#5fd38a', '#c9d84a', '#ffb13a', '#ff7a3a', '#ff4a3f'][i];
      if (on) halo(ctx, x, y, lamp * 1.7, color, i === lit - 1 ? 0.75 + 0.25 * Math.sin(t * 5) : 0.6);
      box(ctx, x - lamp / 2, y - lamp / 2, lamp, lamp, on ? color : '#2c3540');
      box(ctx, x - lamp / 2, y - lamp / 2, lamp, 1, on ? '#ffffff' : '#3d4855');
    }
    const cycle = t % 1.15;
    const ringing = t > 0.35 && cycle < 0.72;
    // With every ring they are a little further from it.
    const shy = Math.floor(Math.max(0, t - 0.35) / 1.15 + (ringing ? 0.35 : 0)) * n;
    for (let side = -1 as -1 | 1; side < 2; side = (side + 2) as -1 | 1) {
      for (let i = pairs - 1; i >= 0; i--) {
        const x = Math.round((cx + side * ((25 + i * 15) * n + (i === 0 ? shy : shy * 0.5))) / n);
        const away = ringing || i > 0 ? side : 0;
        zoomed(ctx, n, 0, table + n, () =>
          bust(ctx, x, 0, mix(i === 0 ? coat : ['#3b4d6b', '#6b3f4a', '#3f6b57'][i % 3], '#0b0f16', 0.12), i * 2 + (side + 1) / 2, away, ringing && i === 1 ? -1 : 0));
      }
    }
    ctx.drawImage(wood, 0, table);
    halo(ctx, cx, table + 8 * n, 26 * n, '#ffd9a0', 0.55);
    zoomed(ctx, n, cx - 15 * n, table - 4 * n, () => telephone(ctx, t, ringing));
    if (ringing) for (let k = 1; k < 4; k++) for (const side of [-1, 1]) {
      ctx.globalAlpha = 0.6 - k * 0.14;
      for (let a = -0.6; a <= 0.6; a += 0.08) box(ctx, cx + side * Math.cos(a) * n * (17 + k * 3), table + 4 * n + Math.sin(a) * n * (17 + k * 3), Math.max(1, n - 1), Math.max(1, n - 1), '#ffd9a0');
    }
    ctx.globalAlpha = 1;
    // A pen that somebody studies with great interest
    for (let i = 0; i < pairs * 2; i++) box(ctx, cx + (i - pairs + 0.5) * 30 * n * 0.9, table + 15 * n + (i % 2) * 5 * n, 9 * n, n, i % 2 ? '#d8d2c0' : '#8fa0b0');
  };
};

/** The first time that the alarm reaches the danger level. */
export const tension: SceneDef<'tension'> = {
  length: 5,
  still: CUT + 0.65,
  words: ({ level }) => ({ head: `DEFCON ${level}`, icon: 'nuclear', line: 'Everyone hears the phone. Nobody owns it.' }),
  picture: ({ me, level }) => (w, h) => {
    const first = door(w, h);
    const second = room(w, h, level, coatOf(me));
    return {
      draw(ctx, t) {
        if (t < CUT) {
          first(ctx, t);
          veil(ctx, w, h, '#04060b', easeOut(span(t, CUT - 0.22, CUT)));
        } else {
          second(ctx, t - CUT);
          veil(ctx, w, h, '#04060b', 1 - span(t, CUT, CUT + 0.3));
        }
      },
    };
  },
  sound: () => ({
    music: [
      tone(0, 55, 2, 0.16, 'sawtooth', 49), ...tune(110, [[2, 0, 1], [2, 3, 1], [3.1, 1, 1], [3.1, 4, 1], [4.2, 0, 0.8], [4.2, 3, 0.8]], 0.06, 'triangle'),
      tone(2, 55, 3, 0.1, 'sine'),
    ],
    noises: [
      gust(0, 1.5, 0.12, 180, 700), ...[0.15, 0.4, 0.65, 0.9, 1.1, 1.3].map(at => hiss(at, 0.06, 0.12, 700)), ...thud(1.5, 0.4), hiss(1.62, 0.3, 0.12, 2300),
      ...ring(2.37), ...ring(3.47), ...ring(4.62, 0.05).slice(0, 4), tone(2.6, 880, 0.12, 0.05, 'square'),
    ],
  }),
};
