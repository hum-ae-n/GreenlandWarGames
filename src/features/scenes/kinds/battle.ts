import { factionColor } from '../../../ui/factionVisuals';
import { easeIn, easeOut, hash, lerp, mix, span } from '../../map/util';
import { drawSmoke, snowfall } from '../../title/props';
import { SHIP_AT, SHIP_W, SHIP_WATER, shipSprite } from '../../title/ship';
import { backdrop, beam, box, drawFlag, farShip, floes, halo, person, pole, reflect, ridge, shipColors, stars, zoomed } from '../../ending/kit';
import { foam, horizon, ripples } from '../paint';
import { gust, hiss, horn, thud, tone } from '../sounds';
import type { SceneDef } from '../types';

/** The alarm in a harbour at night, and every ship in a hurry. Nobody fires in this picture. */
export const battle: SceneDef<'battle'> = {
  length: 3,
  still: 1.7,
  words: ({ zone, attacking, me }) => ({
    head: zone, power: me, icon: 'swords',
    line: attacking ? 'The plan was excellent until it went outdoors.' : 'Visitors. They have not brought cake.',
  }),
  picture: ({ me, foe, attacking }, { flashes }) => (w, h) => {
    const mine = factionColor(me);
    const theirs = factionColor(foe);
    const shore = horizon(w, h);
    const air = backdrop(w, shore, [[0, '#050916'], [0.55, '#141c3c'], [1, '#5a3448']]);
    const hills = ridge(w, { tall: Math.round(Math.min(shore * 0.3, w * 0.16)), seed: 41, rock: '#101a30', snow: '#6d7f9c' });
    const sea = backdrop(w, h - shore, [[0, '#2a3252'], [1, '#060b18']]);
    const flakes = snowfall(Math.round((w * h) / 800));
    const n = w > h && h > 200 ? 2 : 1;
    const quay = h - Math.round(h * (h > w ? 0.3 : 0.2));
    return {
      draw(ctx, t) {
        ctx.drawImage(air, 0, 0);
        stars(ctx, w, shore * 0.7, t, Math.round(w / 7), 0.7);
        beam(ctx, w * 0.2, shore, -1.2 + Math.sin(t * 1.5) * 0.4, h, h * 0.06, '#d9f1ff', 0.24);
        beam(ctx, w * 0.8, shore, -1.9 - Math.sin(t * 1.3) * 0.4, h, h * 0.06, '#d9f1ff', 0.24);
        ctx.drawImage(hills, 0, shore - hills.height + 2);
        ctx.drawImage(sea, 0, shore);
        reflect(ctx, w, shore, h, t, 0.36);
        ripples(ctx, t, w, shore, h, '#8ba6c8', 0.8);
        floes(ctx, w, shore, h, t, 26, '#a9bfd4');
        // On the horizon whoever this is about: lights in a row, coming or waiting.
        for (let i = 0; i < 4; i++) {
          const x = w * (0.98 - i * 0.2) - (attacking ? 0 : t * 9);
          farShip(ctx, x, shore + 2 + (i % 2) * 2, theirs, { left: true, dark: 0.35, tall: i % 3 });
          halo(ctx, x + 12, shore - 8, 5, theirs, 0.5 + 0.4 * Math.sin(t * 5 + i));
        }
        // The first two are away already.
        const go = easeIn(span(t, 0.2, 3.4));
        farShip(ctx, w * 0.1 + go * w * 0.7, shore + 11, mine, { tall: 2 });
        farShip(ctx, w * -0.1 + go * w * 0.66, shore + 17, mine, { tall: 4 });
        const x = Math.round(lerp(-SHIP_W * n * 0.55, w * 0.62, easeOut(span(t, 0.1, 3.3)) * 0.75));
        const y = quay - 6;
        zoomed(ctx, n, x, y - SHIP_WATER * n + Math.sin(t * 3) * n, () => {
          drawSmoke(ctx, t * 2.2, SHIP_AT.funnel[0], SHIP_AT.funnel[1]);
          ctx.drawImage(shipSprite(shipColors(me)), 0, 0, SHIP_W, SHIP_WATER + 2, 0, 0, SHIP_W, SHIP_WATER + 2);
          pole(ctx, 7, 18, 48);
          drawFlag(ctx, me, 8, 19, t * 1.6);
          foam(ctx, t * 2, 4, SHIP_WATER, SHIP_W - 12);
        });
        // The quay: two lamps that turn, and people who have remembered where they should be.
        box(ctx, 0, quay, w, h - quay, '#0d1322');
        box(ctx, 0, quay, w, 1, '#4c5f7c');
        for (let i = 0; i < w / 26; i++) box(ctx, 8 + i * 26, quay + 3, 3, 4, '#1c2740');
        for (const [i, at] of [0.12, 0.88].entries()) {
          const px = Math.round(w * at);
          // Once a second and never sharply: a turning lamp, not a strobe.
          const power = flashes ? 0.5 + 0.5 * Math.sin(t * 6.2 + i * 3) : 0.7;
          pole(ctx, px, quay - 34, quay, 2, '#55657c');
          halo(ctx, px, quay - 36, 34, '#ff5a4a', power);
          box(ctx, px - 3, quay - 39, 7, 5, mix('#5a1a1c', '#ff8a7a', power));
        }
        for (let i = 0; i < 9; i++) {
          const speed = 46 + hash(i, 5) * 40;
          const px = ((hash(i, 6) * (w + 40) + (i % 4 === 3 ? -1 : 1) * t * speed) % (w + 40) + w + 40) % (w + 40) - 20;
          const step = Math.floor(t * 9 + i) % 2;
          zoomed(ctx, n, px, quay + 5 * n + (i % 3) * 3 * n - step * n, () =>
            person(ctx, 0, 0, { coat: i % 2 ? mix(mine, '#10182a', 0.45) : '#4a566c', hood: i % 3 === 0, arms: i === 3 }));
        }
        flakes(ctx, w, h, t * 1.5, 0);
      },
    };
  },
  sound: ({ attacking }) => ({
    music: [
      ...[0, 0.3, 0.6, 0.75, 0.9, 1.2, 1.5, 1.8, 1.95, 2.1, 2.4, 2.55, 2.7].flatMap(at => [tone(at, 82, 0.22, 0.26, 'sine', 40), hiss(at, 0.05, 0.06, 2400)]),
      tone(0, 73.42, 1.5, 0.12, 'sawtooth'), tone(1.5, attacking ? 87.31 : 69.3, 1.5, 0.12, 'sawtooth'),
    ],
    noises: [
      // The siren climbs, thinks better of it, and climbs again.
      tone(0, 330, 0.75, 0.09, 'triangle', 620), tone(0.75, 620, 0.75, 0.09, 'triangle', 330), tone(1.5, 330, 0.75, 0.08, 'triangle', 620), tone(2.25, 620, 0.7, 0.06, 'triangle', 330),
      ...horn(0.9, 1.1, 0.07), gust(0, 3, 0.05), ...thud(2.9, 0.22), ...Array.from({ length: 12 }, (_, i) => hiss(0.3 + i * 0.17, 0.03, 0.05, 900 + (i % 3) * 250)),
    ],
  }),
};
