import type { LandmarkId } from '../../../game/landmarks';
import { factionColor } from '../../../ui/factionVisuals';
import { drawLandmark } from '../../landmarks/art';
import { easeOut, hash, mix, rgb, span } from '../../map/util';
import { wave } from '../../title/ice';
import { snowfall } from '../../title/props';
import { makeSky } from '../../title/sky';
import { backdrop, box, floes, halo, person, reflect, ridge, zoomed } from '../../ending/kit';
import type { Ctx } from '../../ending/kit';
import { coatOf, horizon, ripples, seal, sizeFor } from '../paint';
import { bell, chord, claps, gust, hiss, thud, tone, tune } from '../sounds';
import type { SceneDef } from '../types';

/** What there is to say about each opening. With the name of the building never more than twelve words. */
export const OPENINGS: Record<LandmarkId, string> = {
  opera: 'The speech was moving. So was the audience.',
  sauna: 'Declared open, then shut. The heat was escaping.',
  museum: 'The first visitor has asked for the exit.',
  lighthouse: 'The speech was short. The wind was not.',
  arch: 'Nobody heard the speech. Everybody clapped for warmth.',
  airport: 'The guest of honour has missed his connection.',
  statue: 'It points north. The crowd went indoors.',
  clock: 'Unveiled at noon, three and half past nine.',
};

/** The second at which the scissors close. */
const CUT = 1.75;

/** The pages of the speech, one after another, off with the wind. */
const pages = (ctx: Ctx, t: number, x: number, y: number, n: number, w: number): void => {
  for (let i = 0; i < 6; i++) {
    const at = t - 0.55 - i * 0.42;
    if (at < 0) continue;
    const fly = at * (0.32 + hash(i, 7) * 0.14) * w;
    const px = x + n * 3 + fly;
    const py = y - 11 * n - at * (7 + hash(i, 8) * 9) * n + Math.sin(at * 7 + i) * 2 * n;
    const flat = Math.floor(at * 9 + i) % 3;
    box(ctx, px, py, flat === 1 ? 4 * n : 3 * n, flat === 1 ? n : 4 * n, flat === 2 ? '#d5dfe8' : '#ffffff');
    if (flat !== 1) box(ctx, px + n * 0.5, py + n, 2 * n, Math.max(1, Math.round(n * 0.5)), '#8fa1b2');
  }
};

/** A large useless building, a ribbon, a crowd of three and a speech that the wind takes page by page. */
export const landmark: SceneDef<'landmark'> = {
  length: 4,
  still: 2.15,
  words: ({ name, me, id }) => ({ head: name, power: me, icon: 'trophy', line: OPENINGS[id] }),
  picture: ({ me, id, ground }) => (w, h) => {
    const color = factionColor(me);
    const shore = horizon(w, h);
    const sky = makeSky(w, shore, { low: rgb('#ffcf8a'), high: rgb(color), sunAt: 0.72, sun: rgb('#ffe2a0') });
    const air = new ImageData(w, shore);
    const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.26, w * 0.16)), seed: 31, rock: '#2c4a68', snow: '#e2edf5', dip: true });
    const sea = backdrop(w, h - shore, [[0, '#3f7c9c'], [1, '#0c2643']]);
    const flakes = snowfall(Math.round((w * h) / 1300));
    const n = Math.max(2, sizeFor(w, h, 104, 92));
    // The building in whole steps too, and always too large for the place.
    const m = n + Math.max(1, Math.round(n * 0.6));
    const cx = Math.round(w * 0.5);
    const foot = shore + Math.round((h - shore) * 0.17);

    const land = (ctx: Ctx): void => {
      const wide = w * (ground === 'coast' ? 0.62 : 0.52);
      for (let x = 0; x < w; x++) {
        const far = Math.abs(x - cx) / wide;
        if (far > 1) continue;
        const top = foot - 3 * n + Math.round(far ** 4 * 5 * n + wave(x / 9) * n * 0.6);
        const deep = Math.round((1 - far ** 5) * 21 * n);
        box(ctx, x, top, 1, deep, '#cfe2ee');
        box(ctx, x, top, 1, n, '#ffffff');
        box(ctx, x, top + deep, 1, 2 * n, ground === 'coast' ? '#4a5f78' : '#5f93b3');
      }
    };

    return {
      draw(ctx, t) {
        sky.paint(air.data, t + 5, 0.55, 0);
        ctx.putImageData(air, 0, 0);
        ctx.drawImage(hills, 0, shore - hills.height + 2);
        ctx.drawImage(sea, 0, shore);
        reflect(ctx, w, shore, h, t, 0.22);
        ripples(ctx, t, w, shore, h, '#cfeaf5');
        floes(ctx, w, shore, h, t, ground === 'ice' ? 80 : 30);
        land(ctx);

        const open = easeOut(span(t, CUT, CUT + 0.35));
        if (open > 0) halo(ctx, cx, foot - 17 * m, 24 * m * open, '#ffe9b0', 0.8 * (1 - span(t, 2.4, 3.8)));
        zoomed(ctx, m, cx, foot, () => drawLandmark(ctx, id, 0, 0, 32, { winter: true, owner: me }));

        // The ribbon, from post to post right across the door
        const row = foot + 8 * n;
        const half = 21 * n;
        for (const side of [-1, 1]) {
          box(ctx, cx + side * half - n, row - 11 * n, 2 * n, 12 * n, '#c9a24a');
          box(ctx, cx + side * half - n * 1.5, row - 12 * n, 3 * n, 2 * n, '#ffe08a');
        }
        const drop = easeOut(span(t, CUT, CUT + 0.45));
        for (let i = 0; i < half - n; i += n) {
          const u = i / half;
          const sag = Math.sin(u * Math.PI * 0.5) * 3 * n + Math.sin(t * 6 + u * 9) * n * 0.7;
          for (const side of [-1, 1]) {
            const x = cx + side * (half - i - (side > 0 ? n : 0));
            // Cut in the middle: the free ends come down first.
            box(ctx, x, row - 9 * n + sag + drop * u * 9 * n, n, 2 * n, i % (4 * n) < 2 * n ? '#e2453b' : '#c2322c');
          }
        }

        // Scissors as long as a man, carried by somebody who has waited for this
        const cutter = cx - 8 * n;
        zoomed(ctx, n, cutter, row + 2 * n, () => person(ctx, 0, 0, { coat: coatOf(me), arms: t > CUT }));
        const shut = t > CUT - 0.12 && t < CUT + 0.25;
        for (const side of [-1, 1]) for (let i = 0; i < 6; i++)
          box(ctx, cutter + (4 + i) * n, row - 6 * n + side * (shut ? 0 : Math.round(i * 0.55 * n)), n, n, '#dfe8ef');
        box(ctx, cutter + 2 * n, row - 8 * n, 2 * n, 2 * n, '#e2a02f');
        box(ctx, cutter + 2 * n, row - 5 * n, 2 * n, 2 * n, '#e2a02f');

        // The speech goes on. Nobody has noticed.
        const desk = cx + 31 * n;
        zoomed(ctx, n, desk, row + 3 * n, () => {
          person(ctx, 1, Math.floor(t * 4) % 2 ? 0 : -1, { coat: '#2b3044', hair: '#b9c2cc', arms: Math.floor(t * 2.5) % 3 === 0 });
          box(ctx, -5, -8, 5, 8, '#7a4a2c');
          box(ctx, -6, -9, 7, 1, '#c98a52');
          box(ctx, -5, -12, 1, 3, '#12161f');
          box(ctx, -6, -13, 2, 2, '#12161f');
        });
        pages(ctx, t, desk - 4 * n, row + 3 * n, n, w);

        // The crowd: one claps, one films something else, and one has had enough.
        const away = span(t, 2.3, 4);
        const crowd = row + 11 * n;
        zoomed(ctx, n, cx - 33 * n - away * 16 * n, crowd - 2 * n + (away > 0 && away < 1 ? (Math.floor(t * 8) % 2) * n : 0), () => person(ctx, 0, 0, { coat: '#6b3f4a', hood: true }));
        zoomed(ctx, n, cx - 22 * n, crowd, () => person(ctx, 0, 0, { coat: '#e2a02f', hood: true, arms: t > CUT + 0.2 && Math.floor(t * 9) % 2 === 0 }));
        zoomed(ctx, n, cx + 14 * n, crowd + n, () => {
          person(ctx, 0, 0, { coat: '#3f6b57', hood: true });
          box(ctx, 4, -10, 2, 3, '#0f1826');
          if (t > CUT && t < CUT + 0.12) box(ctx, 6, -10, 1, 1, '#ffffff');
        });
        seal(ctx, t, cx + 26 * n, foot + 25 * n, easeOut(span(t, 0.5, 0.9)));

        // Three pieces of confetti were in the budget, and a few more fell in.
        if (t > CUT) for (let i = 0; i < 26; i++) {
          const at = t - CUT;
          const x = cx + (hash(i, 61) - 0.5) * 62 * n + at * 9 * n;
          const y = row - (26 + hash(i, 62) * 22) * n * Math.min(1, at * 3.5) + at * at * 12 * n;
          if (y < row + 12 * n) box(ctx, x, y, n, Math.floor(at * 8 + i) % 2 ? n : 2 * n, ['#ffd24a', color, '#f4f9fc', '#e2453b'][i % 4]);
        }
        flakes(ctx, w, h, t, 0);
        box(ctx, 0, h - 1, w, 1, mix('#0c2643', '#000000', 0.3));
      },
    };
  },
  sound: () => ({
    music: [
      // A brass band of one, which has practised the first bar
      ...tune(130.81, [[0.15, 7, 0.16], [0.33, 7, 0.1], [0.45, 7, 0.16], [0.63, 12, 0.5], [1.15, 11, 0.22], [1.4, 9, 0.22], [1.85, 12, 0.3], [2.17, 16, 0.3], [2.5, 19, 0.9]], 0.075, 'square'),
      ...chord(0.63, 65.41, [0, 12, 16], 0.9), ...chord(1.85, 65.41, [0, 7, 12, 16], 1.5, 0.06),
    ],
    noises: [
      gust(0, 3.9, 0.07, 300, 800), hiss(CUT - 0.05, 0.04, 0.2, 5200, 'highpass'), hiss(CUT + 0.02, 0.06, 0.16, 3400, 'highpass'), ...thud(CUT + 0.35, 0.12),
      // The speech, too far from the microphone
      ...Array.from({ length: 14 }, (_, i) => tone(0.5 + i * 0.17, 170 + ((i * 41) % 60), 0.08, 0.022, 'sawtooth')),
      ...claps(2.15, 7, 0.08), bell(3, 1318.5, 0.8, 0.05),
    ],
  }),
};
