import { factionColor } from '../../../ui/factionVisuals';
import { easeInOut, easeOut, hash, lerp, mix, rgb, span } from '../../map/util';
import { wave } from '../../title/ice';
import { snowfall } from '../../title/props';
import { makeSky } from '../../title/sky';
import { backdrop, box, drawFlag, floes, halo, person, pole, reflect, ridge, zoomed } from '../../ending/kit';
import type { Ctx } from '../../ending/kit';
import { coatOf, foam, horizon, ripples, seal, sizeFor } from '../paint';
import { bell, chord, gust, hiss, thud, tune } from '../sounds';
import type { SceneDef } from '../types';

const LINES = {
  sea: 'Claimed. The fish have been informed.',
  ice: 'Planted. It drifts off by Tuesday.',
  coast: 'One flag, four gloves, no audience.',
} as const;

/** The first flag of the match goes up on that kind of place, watched by one seal. */
export const zone: SceneDef<'zone'> = {
  length: 3,
  still: 2.2,
  words: ({ zone: name, ground, voted, me }) => ({
    head: name, power: me, icon: 'flag', line: voted ? 'They voted for you. Quietly check the count.' : LINES[ground],
  }),
  picture: ({ me, ground }) => (w, h) => {
    const color = factionColor(me);
    const shore = horizon(w, h);
    const sky = makeSky(w, shore, { low: rgb(color), high: rgb('#6f6bff'), sunAt: 0.24, sun: rgb('#ffb07a') });
    const air = new ImageData(w, shore);
    const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.34, w * 0.2)), seed: 19, rock: '#24405f', snow: '#d8e7f2', dip: true });
    const sea = backdrop(w, h - shore, [[0, '#3a7598'], [1, '#0c2643']]);
    const flakes = snowfall(Math.round((w * h) / 900));
    const n = Math.max(2, sizeFor(w, h, 96, 84));
    const cx = Math.round(w * 0.46);
    const foot = shore + Math.round((h - shore) * (ground === 'sea' ? 0.24 : 0.2));

    const land = (ctx: Ctx): void => {
      const wide = ground === 'ice' ? 0.36 : 0.46;
      for (let x = 0; x < w; x++) {
        const far = Math.abs(x - cx) / (w * wide);
        if (far > 1) continue;
        const rise = ground === 'coast' ? Math.round((1 - far * far) * 9 * n) : Math.round((1 - far ** 6) * 2 * n);
        const top = foot + (ground === 'coast' ? 9 * n : 2 * n) - rise + Math.round(wave(x / 7) * n * 0.7);
        const deep = Math.round(ground === 'coast' ? (1 - far ** 4) * 12 * n : (1 - far ** 4) * 5 * n);
        box(ctx, x, top, 1, deep, '#c4dcea');
        box(ctx, x, top, 1, n, '#ffffff');
        box(ctx, x, top + deep, 1, 2 * n, ground === 'coast' ? '#4a5f78' : '#5f93b3');
      }
      if (ground !== 'ice') return;
      for (let i = 0; i < 26; i++) box(ctx, cx - w * 0.2 + i * 3, foot + 3 * n + wave(i * 0.8) * 5, 4, 1, '#7fb0cc');
    };

    return {
      draw(ctx, t) {
        sky.paint(air.data, t + 12, 0.9, 0);
        ctx.putImageData(air, 0, 0);
        ctx.drawImage(hills, 0, shore - hills.height + 2);
        ctx.drawImage(sea, 0, shore);
        reflect(ctx, w, shore, h, t, 0.26);
        ripples(ctx, t, w, shore, h, '#bfe3f2');
        floes(ctx, w, shore, h, t, ground === 'ice' ? 90 : 34);
        const bob = ground === 'sea' ? Math.sin(t * 2.1) * n : 0;
        const y = foot + bob;
        if (ground !== 'sea') land(ctx);
        else {
          // A buoy that has just been promoted
          foam(ctx, t, cx - 15 * n, foot + 2 * n, 31 * n);
          zoomed(ctx, n, cx, y, () => {
            for (let r = 0; r < 7; r++) box(ctx, -11 + r * 0.5, 1 - r, 23 - r, 1, r === 3 || r === 4 ? '#f4f6f8' : '#d8453b');
            box(ctx, -5, -13, 1, 8, '#93a5b6');
            box(ctx, 5, -13, 1, 8, '#93a5b6');
            box(ctx, -5, -14, 11, 1, '#c3d0db');
          });
        }
        // Up it goes, one pull at a time.
        const pull = span(t, 0.35, 1.55) * 4;
        const up = (Math.floor(pull) + easeOut(pull % 1)) / 4;
        const top = y - 52 * n;
        pole(ctx, cx, top, y, Math.max(1, Math.round(n * 0.7)), '#d5dee6');
        const settle = easeOut(span(t, 1.5, 1.8));
        drawFlag(ctx, me, cx + n, lerp(y - 17 * n, top + n, up), t * (1 + settle * 0.3), n, 0.35 + 0.65 * settle);
        if (settle > 0) halo(ctx, cx, top, 13 * n * settle, '#fff0c0', 0.9 * (1 - span(t, 2, 3)));
        if (ground === 'sea') {
          const away = easeInOut(span(t, 1.7, 3.4));
          zoomed(ctx, n, cx - 38 * n - away * w * 0.2, foot + 5 * n + Math.sin(t * 2.4) * n * 0.6, () => {
            box(ctx, -9, -3, 22, 3, '#e2622f');
            box(ctx, -7, 0, 18, 1, '#8a3420');
            person(ctx, 0, -2, { coat: coatOf(me), hood: true, arms: t > 1.6 });
            person(ctx, 6, -2, { coat: '#e2a02f', hood: true });
          });
        } else {
          const hauling = up < 1 ? Math.floor(t * 6) % 2 : 0;
          zoomed(ctx, n, cx - 8 * n, y + 2 * n, () => {
            person(ctx, -1, hauling, { coat: coatOf(me), hood: true, arms: up < 1 });
            person(ctx, -12, 1, { coat: '#e2a02f', hood: true, arms: t > 1.7 });
          });
          if (ground === 'coast') zoomed(ctx, n, cx + 17 * n, y + 6 * n, () => {
            box(ctx, 0, -9, 17, 9, '#a3382c');
            for (let i = 0; i < 4; i++) box(ctx, -2 + i, -10 - i, 21 - i * 2, 1, '#eef6fa');
            box(ctx, 5, -6, 4, 3, '#ffd58a');
          });
        }
        seal(ctx, t, cx + 34 * n, foot + 13 * n, easeOut(span(t, 1.6, 2)));
        if (n > 2) seal(ctx, t + 1, cx + 34 * n + 14, foot + 13 * n + 4, easeOut(span(t, 2.1, 2.4)) * hash(3, 1));
        flakes(ctx, w, h, t, 0);
        box(ctx, 0, h - 1, w, 1, mix('#0c2643', '#000000', 0.3));
      },
    };
  },
  sound: ({ voted }) => ({
    music: [
      ...tune(146.83, [[0.1, 0, 0.28], [0.4, 7, 0.28], [0.7, 12, 0.28], [1, 16, 0.28], [1.3, 19, 0.3], [1.6, 24, 1.3]], 0.07, 'square'),
      ...chord(0.1, 73.42, [0, 7, 12], 1.4), ...chord(1.6, 73.42, [0, 12, 16, 19], 1.4, 0.06),
    ],
    noises: [
      gust(0, 3, 0.06), ...[0.4, 0.7, 1, 1.3].map(at => hiss(at, 0.09, 0.12, 2100)), ...thud(1.55, 0.2),
      ...(voted ? [bell(1.7, 1046.5, 0.9, 0.1)] : []), hiss(1.75, 0.16, 0.05, 700), hiss(2.1, 0.2, 0.05, 620),
    ],
  }),
};
