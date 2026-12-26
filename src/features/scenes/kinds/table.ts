import type { FactionId } from '../../../types/game';
import { factionColor } from '../../../ui/factionVisuals';
import { easeIn, easeOut, hash, lerp, mix, span } from '../../map/util';
import { snowfall } from '../../title/props';
import { backdrop, box, drawFlag, halo, person, pole, ridge, zoomed } from '../../ending/kit';
import type { Ctx } from '../../ending/kit';
import { bust, coatOf, sizeFor } from '../paint';
import { bell, chord, gust, hiss, thud, tone, tune } from '../sounds';
import type { SceneDef } from '../types';

const PAPER = '#f6eedb';

/** One room for the beginning and the end of a treaty: a window, two flags, and a table that has seen both. */
const roomFor = (w: number, h: number, warm: boolean) => {
  const table = Math.round(h * (h > w ? 0.5 : 0.56));
  const n = Math.max(2, sizeFor(w, h, 100, 74));
  const wall = backdrop(w, table, warm ? [[0, '#3d2a22'], [1, '#8a6244']] : [[0, '#1b1d2c'], [1, '#444660']]);
  const floor = backdrop(w, h - table, warm ? [[0, '#6b412a'], [1, '#1d100b']] : [[0, '#33324a'], [1, '#0b0b14']]);
  const gw = 44 * n;
  const gh = 30 * n;
  const view = backdrop(gw, gh, warm ? [[0, '#4a86b4'], [1, '#f2fbff']] : [[0, '#0c1428'], [1, '#42556e']]);
  const hills = ridge(gw, { tall: Math.round(gh * 0.4), seed: 8, rock: warm ? '#5a86a8' : '#1a2844', snow: warm ? '#ffffff' : '#7a8ca6' });
  const flakes = snowfall(30);
  const cx = Math.round(w / 2);
  // Nothing that matters may stand behind the bar at the top.
  const top = Math.round(h * 0.07) + 2;
  const gy = Math.max(top, table - 62 * n);
  const mast = Math.max(top, table - 46 * n);
  return {
    table, n, cx, top,
    back(ctx: Ctx, t: number, left: FactionId | null, right: FactionId | null, bare: 'left' | 'right' | null): void {
      ctx.drawImage(wall, 0, 0);
      box(ctx, cx - gw / 2 - 2 * n, gy - 2 * n, gw + 4 * n, gh + 4 * n, warm ? '#c9a06a' : '#4a4a5c');
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - gw / 2, gy, gw, gh);
      ctx.clip();
      ctx.translate(cx - gw / 2, gy);
      ctx.drawImage(view, 0, 0);
      ctx.drawImage(hills, 0, gh - hills.height + 2);
      flakes(ctx, gw, gh, t * (warm ? 1 : 2.4), 0);
      ctx.restore();
      box(ctx, cx - n / 2, gy, n, gh, warm ? '#c9a06a' : '#4a4a5c');
      for (const [side, flag] of [[-1, left], [1, right]] as const) {
        const x = Math.round(cx + side * 42 * n) - (side > 0 ? 0 : 4 * n);
        // Without its flag a pole has nothing to stand still for.
        const lean = bare === (side < 0 ? 'left' : 'right') ? Math.round(Math.sin(t * 7) * 2 * n * Math.max(0, 1 - t / 2.2)) : 0;
        pole(ctx, x + lean, mast, table + 9 * n, Math.max(1, n - 1), '#d8b04a');
        if (flag) drawFlag(ctx, flag, x + n, mast + n, t * 0.4 + side, n, 0.24);
      }
      ctx.drawImage(floor, 0, table);
    },
    desk(ctx: Ctx): void {
      for (let r = 0; r < 7 * n; r++) box(ctx, cx - 38 * n - r * 0.4, table + r, 76 * n + r * 0.8, 1, mix(warm ? '#d09a62' : '#56566c', warm ? '#8a5630' : '#33334a', r / (7 * n)));
      box(ctx, cx - 38 * n, table, 76 * n, Math.max(1, n - 1), warm ? '#f6d29c' : '#85859f');
      box(ctx, cx - 40 * n, table + 7 * n, 80 * n, 5 * n, warm ? '#5c3820' : '#1f1f2e');
      for (const side of [-1, 1]) box(ctx, cx + side * 33 * n - 2 * n, table + 12 * n, 4 * n, 14 * n, warm ? '#4a2c1a' : '#181824');
    },
  };
};

const clock = (ctx: Ctx, x: number, y: number, n: number, turn: number): void => {
  const r = 6 * n;
  for (let dy = -r; dy <= r; dy++) box(ctx, x - Math.sqrt(r * r - dy * dy), y + dy, Math.sqrt(r * r - dy * dy) * 2, 1, '#2a1c14');
  for (let dy = -r + n; dy <= r - n; dy++) box(ctx, x - Math.sqrt((r - n) ** 2 - dy * dy), y + dy, Math.sqrt((r - n) ** 2 - dy * dy) * 2, 1, '#f4f1e8');
  for (const [a, long] of [[turn, 0.72], [turn / 12, 0.45]]) for (let k = 0; k < r * long; k++) box(ctx, x + Math.sin(a) * k, y - Math.cos(a) * k, Math.max(1, n - 1), Math.max(1, n - 1), '#1a1a24');
};

/** Two pens, one handshake, and nobody who knows how to end it. */
export const signed: SceneDef<'signed'> = {
  length: 4,
  still: 2.4,
  words: ({ treaty, other }) => ({ head: treaty, power: other, icon: 'handshake', line: 'Handshake, minute three. Nobody lets go.' }),
  picture: ({ me, other }) => (w, h) => {
    const room = roomFor(w, h, true);
    const { table, n, cx } = room;
    return {
      draw(ctx, t) {
        room.back(ctx, t, me, other, null);
        // The hands of the clock run while theirs do not come apart.
        clock(ctx, cx, Math.max(room.top + 7 * n, table - 56 * n), n, easeIn(span(t, 1.2, 4)) * 26 + t * 0.3);
        const writes = t < 1.05;
        const meet = easeOut(span(t, 1.05, 1.35));
        const pump = meet >= 1 ? Math.sin(t * 11) * 2 * (1 - span(t, 3, 4) * 0.5) : 0;
        zoomed(ctx, n, cx, table + n, () => {
          // Somebody behind them looks at the time.
          person(ctx, -4, -2, { coat: '#4a4f5c', hair: '#d8dce2' });
          person(ctx, 6, -2, { coat: '#55447a', arms: t > 2.6 && Math.floor(t * 2) % 2 === 0 });
          bust(ctx, -20, 0, coatOf(me), 0, writes ? 0 : 1, writes ? 1 : 0);
          bust(ctx, 20, 0, coatOf(other), 1, writes ? 0 : -1, writes ? 1 : 0);
          // Smiles, held for the cameras
          if (!writes) for (const [x, who] of [[-18, 0], [19, 1]]) box(ctx, x + who, -12, 2, 1, '#7a2a2a');
          if (meet > 0) {
            const reach = 13 * meet;
            box(ctx, -14, -7 + pump * 0.4, reach, 3, mix(factionColor(me), '#141b2e', 0.4));
            box(ctx, 15 - reach, -7 + pump * 0.4, reach, 3, mix(factionColor(other), '#141b2e', 0.4));
            if (meet >= 1) {
              box(ctx, -3, -8 + pump, 4, 4, '#e3b796');
              box(ctx, 0, -8 + pump, 4, 4, '#c99572');
            }
          }
        });
        room.desk(ctx);
        for (const side of [-1, 1]) {
          const x = cx + side * 15 * n;
          box(ctx, x - 7 * n, table + n, 14 * n, 5 * n, PAPER);
          for (let r = 0; r < 3; r++) box(ctx, x - 5 * n, table + (1.8 + r) * n, (7 + hash(r, side + 2) * 3) * n, 1, '#a3977d');
          const line = span(t, 0.15, 1) * 9;
          for (let k = 0; k < line; k++) box(ctx, x + (-5 + k) * n, table + 5 * n - Math.abs(Math.sin(k * 1.7)) * n, n, Math.max(1, n / 2), '#1d3a8a');
          if (writes) for (let k = 0; k < 7; k++) box(ctx, x + (-5 + line + k * 0.5) * n, table + (4 - k) * n, n, n, k < 2 ? '#d8b04a' : factionColor(side < 0 ? me : other));
          else box(ctx, x - 3 * n, table + 5 * n, 8 * n, n, factionColor(side < 0 ? me : other));
        }
        // Cameras, politely: a small warm light and no flash
        for (let i = 0; i < 3; i++) halo(ctx, w * (0.2 + i * 0.3), h - 4, 10 * n, '#fff3cf', 0.45 * Math.max(0, Math.sin(t * 2.4 + i * 2)));
      },
    };
  },
  sound: () => ({
    music: [
      ...tune(130.81, [[0, 12, 0.24], [0.25, 16, 0.24], [0.5, 19, 0.24], [0.75, 16, 0.24], [1, 24, 0.9], [2, 23, 0.24], [2.25, 24, 0.24], [2.5, 23, 0.24], [2.75, 24, 0.24], [3, 23, 0.24], [3.25, 24, 0.7]], 0.08, 'triangle'),
      ...chord(0, 65.41, [0, 12, 16], 1), ...chord(1, 65.41, [5, 17, 21], 1), ...chord(2, 65.41, [7, 14, 19], 1.25), ...chord(3.25, 65.41, [0, 12, 19], 0.75),
    ],
    noises: [
      ...[0.15, 0.27, 0.4, 0.52, 0.66, 0.8, 0.94].map(at => hiss(at, 0.09, 0.08, 2900 + ((at * 977) % 900))), ...thud(1.32, 0.2),
      ...[1.6, 2.17, 2.74, 3.31].map(at => hiss(at, 0.05, 0.07, 1100)), ...Array.from({ length: 12 }, (_, i) => tone(1.4 + i * 0.2, i % 2 ? 1900 : 1700, 0.02, 0.05, 'square')),
    ],
  }),
};

/** The same table. The other chair is on the floor, and one pen makes its own way out. */
export const broken: SceneDef<'broken'> = {
  length: 4,
  still: 1.5,
  words: ({ treaty, mine, other }) => ({
    head: treaty, power: other, icon: 'files', line: mine ? 'Torn up neatly. You kept the pen.' : 'Same table. More room for your elbows.',
  }),
  picture: ({ me, other, mine }) => (w, h) => {
    const room = roomFor(w, h, false);
    const { table, n, cx } = room;
    // Whoever left has taken the flag along.
    const [left, right] = mine ? [null, other] : [me, null];
    return {
      draw(ctx, t) {
        room.back(ctx, t, left, right, mine ? 'left' : 'right');
        const chair = (x: number, down: boolean): void => zoomed(ctx, n, x, table + 2 * n, () => {
          if (down) {
            box(ctx, -12, 19, 20, 3, '#5a4a5a');
            box(ctx, 5, 10, 3, 12, '#6d5c6d');
            box(ctx, -12, 14, 2, 5, '#3c323f');
          } else {
            box(ctx, -7, -22, 14, 22, '#4c4256');
            box(ctx, -5, -20, 10, 16, '#6a5d78');
            box(ctx, -7, -22, 14, 1, '#9a8ca8');
          }
        });
        chair(cx + (mine ? 20 : -20) * n, false);
        // Nobody has turned the lamp off. It swings, because a door was shut with feeling.
        const swing = Math.sin(t * 3.4) * 0.3 * Math.max(0, 1 - t / 5);
        const lx = cx + Math.sin(swing) * 26 * n;
        const ly = Math.max(room.top + 6 * n, table - 44 * n);
        for (let k = 0; k < ly; k += 2) box(ctx, lerp(cx, lx, k / ly), k, 1, 2, '#6d6d80');
        halo(ctx, lx, ly, 30 * n, '#ffe0a8', 0.6);
        zoomed(ctx, n, lx, ly, () => { for (let r = 0; r < 4; r++) box(ctx, -2 - r, -4 + r, 5 + r * 2, 1, '#2f8a5a'); box(ctx, -2, 0, 5, 1, '#fff3cf'); });
        room.desk(ctx);
        chair(cx + (mine ? -26 : 26) * n, true);
        // The treaty, now in two parts
        const apart = easeOut(span(t, 0.2, 0.7)) * 7 * n;
        for (const side of [-1, 1]) for (let r = 0; r < 5 * n; r++) {
          const edge = Math.round(Math.sin(r * 2.1) * n * 0.8);
          const from = side < 0 ? cx - 9 * n - apart : cx + edge + apart;
          box(ctx, from, table + n + r, 9 * n + (side < 0 ? edge : -edge), 1, r % (2 * n) === n ? '#a39c8c' : '#d9d3c4');
        }
        // One pen rolls, hesitates at the edge, and goes.
        const roll = span(t, 0.9, 2.2);
        const drop = easeIn(span(t, 2.45, 2.85));
        const px = cx + (mine ? -1 : 1) * lerp(12, 39, 1 - (1 - roll) ** 2) * n;
        const py = lerp(table + 3 * n, table + 25 * n, drop);
        const pen = factionColor(mine ? me : other);
        for (let k = 0; k < 7; k++) box(ctx, px + (k - 3) * n, py + (drop > 0 && drop < 1 ? (k - 3) * n * 0.7 : 0), n, n, k === 0 ? '#d8b04a' : (k + Math.floor(roll * 14)) % 3 ? pen : mix(pen, '#ffffff', 0.4));
        zoomed(ctx, n, cx + (mine ? 27 : -27) * n, table + 3 * n, () => {
          box(ctx, -2, -4, 5, 5, '#e8ecf2');
          box(ctx, 3, -3, 2, 3, '#e8ecf2');
          for (let i = 0; i < 6; i++) {
            const age = (t * 0.6 + i / 6) % 1;
            ctx.globalAlpha = 0.4 * (1 - age);
            box(ctx, Math.sin(age * 6 + i) * 1.4, -5 - age * 9, 1, 2, '#dfe6f0');
          }
          ctx.globalAlpha = 1;
        });
      },
    };
  },
  sound: () => ({
    music: [
      ...tune(110, [[0.5, 12, 0.5], [1, 10, 0.5], [1.5, 7, 0.7], [2.5, 6, 0.4], [3, 5, 0.9]], 0.08, 'triangle'),
      ...chord(0.5, 55, [0, 12, 15], 1.6), ...chord(2.5, 55, [-5, 7, 11], 1.4),
    ],
    noises: [
      ...thud(0, 0.36), hiss(0.02, 0.12, 0.16, 1800), ...[0.22, 0.32, 0.42, 0.52].map(at => hiss(at, 0.12, 0.14, 3200, 'highpass')), gust(0.2, 3.6, 0.05),
      ...Array.from({ length: 9 }, (_, i) => tone(0.95 + i * 0.14, 900 - i * 14, 0.02, 0.06, 'square')), bell(2.85, 1760, 0.5, 0.07), bell(3.02, 1650, 0.3, 0.04),
    ],
  }),
};
