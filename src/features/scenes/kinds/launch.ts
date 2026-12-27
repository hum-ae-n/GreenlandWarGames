import { SATELLITES } from '../../../game/orbit';
import type { FactionId } from '../../../types/game';
import { factionColor } from '../../../ui/factionVisuals';
import { backdrop, box, floes, halo, person, reflect, ridge, zoomed } from '../../ending/kit';
import type { Ctx } from '../../ending/kit';
import { easeIn, easeOut, hash, lerp, mix, rgb, span } from '../../map/util';
import { makeSky } from '../../title/sky';
import { coatOf, horizon, ripples, seal, sizeFor } from '../paint';
import { bell, chord, gust, hiss, thud, tone, tune } from '../sounds';
import type { SceneDef } from '../types';

const LINES: Partial<Record<FactionId, string>> = {
  usa: 'One man clapped. He owns the pad.',
  russia: 'The neighbouring lake has been warned.',
  china: 'On time, to the second. So was the applause.',
  eu: 'Twenty-seven flags on one rocket. It still rose.',
};

/** The second at which it leaves the ground. */
const LIFT = 1.1;

/** A rocket 9 points wide and 34 tall, standing on y = 0. */
const rocket = (ctx: Ctx, color: string): void => {
  box(ctx, -3, -28, 7, 26, '#e9f0f6');
  box(ctx, 2, -28, 2, 26, '#a9b9c9');
  box(ctx, -2, -31, 5, 3, color);
  box(ctx, -1, -33, 3, 2, color);
  box(ctx, 0, -34, 1, 1, color);
  box(ctx, -3, -22, 7, 3, color);
  box(ctx, -1, -17, 2, 2, '#1c2738');
  box(ctx, -1, -13, 2, 2, '#1c2738');
  box(ctx, -5, -7, 2, 6, color);
  box(ctx, 4, -7, 2, 6, mix(color, '#000814', 0.35));
  box(ctx, -2, -2, 5, 2, '#39424f');
};

/** A rocket leaves the ice, and a string of satellites crosses the stars soon after. A seal has seen better. */
export const launch: SceneDef<'launch'> = {
  length: 4.6,
  still: 2,
  words: ({ me }) => ({ head: `${SATELLITES[me] ?? 'The rocket'} is up`, power: me, icon: 'space', line: LINES[me] ?? 'It rose. Everybody is as surprised as you.' }),
  picture: ({ me }) => (w, h) => {
    const color = factionColor(me);
    const shore = horizon(w, h);
    const sky = makeSky(w, shore, { low: rgb('#3dffb0'), high: rgb(mix(color, '#7a5cff', 0.5)), sunAt: 0.2, sun: rgb('#ff8f5a') });
    const hills = ridge(w, { tall: Math.round(h * 0.1), seed: 12, rock: '#1c3148', snow: '#8fb4cc', dip: true });
    const sea = backdrop(w, h - shore, [[0, '#2a6a86'], [0.3, '#123f60'], [1, '#051426']]);
    const n = sizeFor(w, h, 110, 120);
    const m = n * 2;
    const cx = Math.round(w * 0.5);
    const foot = shore + Math.round(h * 0.13);
    const [half, deep] = [Math.min(w * 0.4, 52 * n), 13 * n];
    let air: ImageData | null = null;
    return {
      draw(ctx, t) {
        air ??= ctx.createImageData(w, shore);
        sky.paint(air.data, t + 3, 0.6, 0);
        ctx.putImageData(air, 0, 0);

        // Those of the last launch, in single file. Somebody down there makes a wish.
        const train = span(t, 2.5, 4.6);
        if (train > 0) for (let i = 0; i < 11; i++) {
          const p = train * 1.5 - i * 0.045;
          if (p <= 0 || p >= 1) continue;
          const x = lerp(-0.05, 1.05, p) * w;
          const y = shore * (0.42 - Math.sin(p * Math.PI) * 0.26);
          box(ctx, x, y, n, n, '#ffffff');
          ctx.globalAlpha = 0.4;
          box(ctx, x - n, y, 3 * n, n, color);
          ctx.globalAlpha = 1;
        }

        ctx.drawImage(hills, 0, shore - hills.height + 2);
        ctx.drawImage(sea, 0, shore);
        reflect(ctx, w, shore, h, t, 0.25);
        ripples(ctx, t, w, shore, h, '#cfeaf5');
        floes(ctx, w, shore, h, t, 60);
        for (let y = -deep; y <= deep; y++) {
          const wide = half * Math.sqrt(1 - (y / deep) ** 2) + (hash(y, 4) - 0.5) * 6 * n;
          box(ctx, cx - wide, foot + y, wide * 2, 1, y < -deep * 0.5 ? '#f3fafd' : y > deep * 0.8 ? '#6fa0ba' : '#cfe3ee');
        }

        // Pad and tower
        box(ctx, cx - 12 * n, foot - 2 * n, 24 * n, 4 * n, '#49586a');
        box(ctx, cx - 12 * n, foot - 2 * n, 24 * n, n, '#8496a8');
        const lean = easeOut(span(t, LIFT - 0.3, LIFT + 0.3)) * 5 * n;
        for (let i = 0; i < 30; i++) {
          box(ctx, cx + 14 * n, foot - (i * 2 + 2) * n, n, 2 * n, '#c8553d');
          box(ctx, cx + 18 * n, foot - (i * 2 + 2) * n, n, 2 * n, '#9c3f2f');
          if (i % 3 === 0) box(ctx, cx + 14 * n, foot - (i * 2 + 2) * n, 5 * n, n, '#c8553d');
        }
        box(ctx, cx + 8 * n + lean, foot - 42 * n, 7 * n, 2 * n, '#d8dfe6');

        const up = easeIn(span(t, LIFT, LIFT + 1.7));
        const base = foot - 2 * n - up * (foot + 60 * n);
        const lit = t > LIFT - 0.45;
        if (lit && up < 1) {
          halo(ctx, cx, base + 6 * n, (22 + Math.sin(t * 40) * 2) * n, '#ffd27a', 0.9);
          for (let i = 0; i < 16; i++) {
            const long = (i / 16) * (t > LIFT ? 24 : 6) * n;
            const wide = (4 - (i / 16) * 3 + hash(i, Math.floor(t * 24)) * 2) * n;
            box(ctx, cx - wide, base + long, wide * 2, 2 * n, i < 5 ? '#fff6d8' : i < 11 ? '#ffc94f' : '#ff7a3a');
          }
        }
        zoomed(ctx, m, cx, base, () => rocket(ctx, color));

        // Smoke that has nowhere to go but sideways
        if (lit) for (let i = 0; i < 90; i++) {
          const born = LIFT - 0.45 + hash(i, 5) * 1.5;
          const age = t - born;
          if (age < 0) continue;
          const side = i % 2 ? 1 : -1;
          const x = cx + side * easeOut(Math.min(1, age / 1.8)) * (10 + hash(i, 6) * 44) * n;
          const y = foot - (hash(i, 7) * 7 + age * 3) * n;
          const size = (3 + hash(i, 8) * 7 + age * 2) * n;
          ctx.globalAlpha = Math.max(0, 0.75 - age * 0.24);
          box(ctx, x - size / 2, y - size / 2, size, size * 0.7, age < 0.3 ? '#ffe2ae' : i % 3 ? '#e6edf3' : '#b7c6d4');
        }
        ctx.globalAlpha = 1;

        // The press, the owner, and somebody who has seen better
        zoomed(ctx, n, cx - 34 * n, foot + 8 * n, () => person(ctx, 0, 0, { coat: coatOf(me), arms: t > LIFT + 0.4 && Math.floor(t * 7) % 2 === 0 }));
        zoomed(ctx, n, cx - 25 * n, foot + 10 * n, () => person(ctx, 0, 0, { coat: '#e2a02f', hood: true }));
        seal(ctx, t, cx + 34 * n, foot + 22 * n, easeOut(span(t, 0.4, 0.8)));
      },
    };
  },
  sound: () => ({
    music: [
      ...tune(130.81, [[1.2, 0, 0.3], [1.5, 7, 0.3], [1.8, 12, 0.6], [2.5, 16, 0.25], [2.75, 19, 0.25], [3, 24, 1.2]], 0.07, 'triangle'),
      ...chord(1.8, 65.41, [0, 12, 19], 0.7), ...chord(3, 65.41, [0, 7, 16, 24], 1.4, 0.05),
    ],
    noises: [
      ...[0.15, 0.4, 0.65].map(at => tone(at, 880, 0.08, 0.05, 'square')), hiss(LIFT - 0.45, 2.2, 0.26, 240, 'lowpass'), gust(LIFT, 2, 0.16, 180, 900), ...thud(LIFT, 0.3),
      bell(2.7, 1568, 0.9, 0.05), bell(3.1, 2093, 1, 0.04),
    ],
  }),
};
