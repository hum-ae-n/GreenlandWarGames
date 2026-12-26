import { easeIn, easeInOut, hash, lerp, mix, rgb, span } from '../../map/util';
import { snowfall } from '../../title/props';
import { makeSky } from '../../title/sky';
import { backdrop, box, halo, person, reflect, ridge, veil, zoomed } from '../../ending/kit';
import type { Ctx } from '../../ending/kit';
import { foam, horizon, ripples, sizeFor } from '../paint';
import { bell, chord, crack, gust, horn, tune } from '../sounds';
import type { SceneDef } from '../types';

const BOXES = ['#e0483b', '#ffc93c', '#3f8fd0', '#4fb58a', '#e8894a', '#c9d3dc'];
const HULLS = ['#c23a31', '#2c5fa8', '#2f7d62', '#7a4a9c'];

/** A freighter 74 points long with its waterline at y, bow to the right. */
const freighter = (ctx: Ctx, i: number, t: number): void => {
  const hull = HULLS[i % HULLS.length];
  for (let c = 0; c < 8; c++) for (let r = 0; r < 1 + Math.floor(hash(c, i + 31) * 3); r++) {
    const fill = BOXES[Math.floor(hash(c * 3 + i, r + 7) * BOXES.length)];
    box(ctx, 17 + c * 6, -12 - r * 4, 5, 3, fill);
    box(ctx, 17 + c * 6, -12 - r * 4, 5, 1, mix(fill, '#ffffff', 0.4));
  }
  box(ctx, 5, -24, 9, 16, '#e6ebf0');
  box(ctx, 3, -27, 13, 4, '#f7f9fb');
  for (let k = 0; k < 3; k++) box(ctx, 5 + k * 4, -26, 2, 1, '#ffd58a');
  box(ctx, 1, -20, 3, 12, hull);
  for (let r = 0; r < 9; r++) box(ctx, r > 6 ? r - 6 : 0, -8 + r, 74 - r * 0.7 - (r > 6 ? r - 6 : 0), 1, r === 0 ? '#ffffff' : r > 6 ? '#5b1b1f' : mix(hull, '#0a0f1a', r / 14));
  if ((t + i) % 1.4 < 0.4) box(ctx, 9, -29, 1, 1, '#ff6b61');
};

/** The ice parts, and out of the mist comes a queue that was only passing by. */
export const route: SceneDef<'route'> = {
  length: 5,
  still: 3.6,
  words: ({ route: name }) => ({ head: name, icon: 'anchor', line: 'Open all winter. The queue was just passing.' }),
  picture: () => (w, h) => {
    const shore = horizon(w, h);
    const sky = makeSky(w, shore, { low: rgb('#6bffd0'), high: rgb('#5c7cff'), sunAt: 0.5, sun: rgb('#ffc27a') });
    const air = new ImageData(w, shore);
    const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.26, w * 0.14)), seed: 63, rock: '#2c4666', snow: '#e4eff7', dip: true });
    const sea = backdrop(w, h - shore, [[0, '#2f7f98'], [1, '#082036']]);
    const flakes = snowfall(Math.round((w * h) / 1100));
    const n = Math.max(1, sizeFor(w, h, 130, 78));
    const lane = shore + Math.round((h - shore) * 0.36);
    const depth = h - shore;
    /** One half of the ice, seen from the ship lane: each row keeps an edge of its own. */
    const half = (ctx: Ctx, side: -1 | 1, open: number): void => {
      for (let y = 0; y < depth; y++) {
        const near = y / depth;
        const edge = Math.sin(y * 0.55) * (1 + near * 5) + (hash(y >> 2, 6) - 0.5) * (3 + near * 9);
        const gap = open * w * (0.34 + near * 0.62) + edge * Math.min(1, open * 5);
        const x = Math.round(w / 2 + side * Math.max(0, gap));
        const [from, wide] = side < 0 ? [0, x] : [x, w - x];
        if (wide <= 0) continue;
        box(ctx, from, shore + y, wide, 1, mix('#f4fafd', '#a9cbdf', near * 0.65 + (hash(y, 2) - 0.5) * 0.12));
        box(ctx, side < 0 ? x - 2 : x, shore + y, 2, 1, '#6fa3c0');
      }
      // Ridges in the ice, which travel with it
      for (let i = 0; i < 16; i++) {
        const near = hash(i, 9);
        const x = w / 2 + side * (hash(i, 8) * w * 0.55 + open * w * (0.34 + near * 0.62) + 8);
        box(ctx, x, shore + near * depth, 6 + near * 18, 1, '#8fb9d2');
        box(ctx, x + 2, shore + near * depth - 1, 4 + near * 12, 1, '#ffffff');
      }
    };
    return {
      draw(ctx, t) {
        sky.paint(air.data, t + 30, 0.8, 0);
        ctx.putImageData(air, 0, 0);
        ctx.drawImage(hills, 0, shore - hills.height + 2);
        ctx.drawImage(sea, 0, shore);
        reflect(ctx, w, shore, h, t, 0.32);
        ripples(ctx, t * 1.4, w, shore, h, '#c8f0f4');
        const open = easeInOut(span(t, 0.75, 2.6));
        half(ctx, -1, open);
        half(ctx, 1, open);
        // The crack that starts it all, from the horizon to our feet
        if (t < 1.3) {
          const reach = easeIn(span(t, 0.15, 0.75));
          for (let y = 0; y < depth * reach; y++) box(ctx, w / 2 + Math.sin(y * 0.55) * (1 + (y / depth) * 5) - 1, shore + y, 2 + (y / depth) * 3, 1, '#173f58');
        }
        // Bumper to bumper. They speed up, as people do when they are being watched.
        const lead = lerp(-20 * n, w + 260 * n, easeIn(span(t, 1.5, 6)) * 0.55 + span(t, 1.5, 6) * 0.45);
        for (let i = 3; i >= 0; i--) {
          const x = lead - (i + 1) * 80 * n;
          if (x > w || x < -80 * n) continue;
          zoomed(ctx, n, x, lane + Math.sin(t * 2 + i) * n * 0.6, () => {
            freighter(ctx, i, t);
            foam(ctx, t * 1.6, 2, 1, 70);
          });
          halo(ctx, x + 72 * n, lane - 7 * n, 7 * n, '#fff3cf', 0.7);
        }
        // Last in the queue: a rowing boat. It has a ticket.
        const boat = lead - 4 * 80 * n - 34 * n;
        if (boat < w && boat > -30 * n) zoomed(ctx, n, boat, lane + 2 * n + Math.sin(t * 3) * n, () => {
          box(ctx, 0, -3, 19, 3, '#8a5630');
          box(ctx, 2, 0, 15, 1, '#4a2c1a');
          person(ctx, 7, -2, { coat: '#e2a02f', hood: true, arms: Math.floor(t * 3) % 2 === 0 });
        });
        flakes(ctx, w, h, t, 0);
        veil(ctx, w, h, '#dff0f8', 0.22 * (1 - span(t, 1.2, 2.6)));
      },
    };
  },
  sound: () => ({
    music: [
      ...tune(87.31, [[1.5, 12, 0.5], [2, 16, 0.5], [2.5, 19, 0.5], [3, 24, 0.7], [3.75, 23, 0.25], [4, 19, 0.9]], 0.08, 'triangle'),
      ...chord(0, 87.31, [0, 7], 1.5, 0.05), ...chord(1.5, 87.31, [0, 12, 16], 1.5), ...chord(3, 87.31, [5, 17, 21], 1), ...chord(4, 87.31, [0, 12, 19], 1), bell(0.8, 1396.9, 1.4, 0.06),
    ],
    noises: [gust(0, 4.8, 0.07, 240, 700), ...crack(0.15), ...crack(0.5, 0.2), ...crack(0.8, 0.24), ...crack(1.3, 0.12), ...horn(2.1, 0.8, 0.09), ...horn(3, 0.5, 0.07, 116.5), ...horn(3.6, 0.35, 0.06, 130.8), ...horn(4.1, 0.25, 0.04, 293.7)],
  }),
};
