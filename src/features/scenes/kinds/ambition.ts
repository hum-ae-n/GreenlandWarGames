import { FACTION_VISUALS, factionColor } from '../../../ui/factionVisuals';
import { easeIn, easeOut, hash, lerp, mix, span } from '../../map/util';
import { GRID, portraitShapes } from '../../leaders/portrait';
import { COATS, FLAG_H, FLAG_W, backdrop, beam, box, flagSprite, person, zoomed } from '../../ending/kit';
import type { Ctx } from '../../ending/kit';
import { sizeFor } from '../paint';
import { chord, claps, gust, hiss, thud, tone, tune } from '../sounds';
import type { SceneDef } from '../types';

/** A leader from the rows of the portrait, on whole pixels. */
const leader = (ctx: Ctx, id: Parameters<typeof portraitShapes>[0], mouth: 0 | 1 | 2, blink: boolean): void => {
  for (const [color, path] of portraitShapes(id, { mood: 'pleased', blink, mouth })) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
  }
};

/** A rival says at a lectern what it wants to win by, in front of a flag that is slightly too large. */
export const ambition: SceneDef<'ambition'> = {
  length: 5,
  still: 2.9,
  words: ({ who, goal, rival }) => ({ head: `${who} wants ${goal}`, power: rival, icon: 'crown', line: 'Five microphones. No questions. Falling flag.' }),
  picture: ({ rival }) => (w, h) => {
    const color = factionColor(rival);
    const id = FACTION_VISUALS[rival].leader ?? 'nato_chief';
    const floor = Math.round(h * (h > w ? 0.6 : 0.68));
    const wall = backdrop(w, floor, [[0, '#0d0f1c'], [1, mix(color, '#12152a', 0.72)]]);
    const stage = backdrop(w, h - floor, [[0, '#6b4a30'], [0.2, '#3a271c'], [1, '#0c0809']]);
    const face = Math.max(2, sizeFor(w, h, 62, 64));
    // Wide enough to leave the stage on both sides.
    const big = Math.ceil((w * 1.06) / FLAG_W);
    const cx = Math.round(w / 2);
    const top = Math.round(h * 0.05);
    const wide = big * FLAG_W;
    // On a wide screen every stripe still has to be seen, so there it is only too wide.
    const row = Math.min(big, Math.ceil((floor * 0.98) / FLAG_H));
    const tall = FLAG_H * row;
    return {
      draw(ctx, t) {
        ctx.drawImage(wall, 0, 0);
        const fall = easeIn(span(t, 0.25, 0.85));
        const shake = t > 0.85 ? Math.sin((t - 0.85) * 26) * 2 * Math.max(0, 1 - (t - 0.85) * 2.4) : 0;
        // The left corner has had enough by the end.
        const slip = easeOut(span(t, 3.5, 4.1));
        const sprite = flagSprite(rival);
        for (let i = 0; i < FLAG_W; i++) {
          const x = Math.round(cx - wide / 2 + i * big);
          const sag = Math.sin((i / FLAG_W) * Math.PI) * big * 0.9 + Math.sin(t * 1.7 - i * 0.5) * big * 0.18;
          const y = Math.round(lerp(-tall - big, top, fall) + sag + shake + slip * Math.max(0, 1 - i / 11) * tall * 0.5);
          ctx.drawImage(sprite, i, 0, 1, FLAG_H, x, y, big, tall);
          const lit = Math.cos(t * 1.7 - i * 0.5);
          ctx.globalAlpha = 0.14;
          box(ctx, x, y, big, tall, lit > 0 ? '#ffffff' : '#000814');
          ctx.globalAlpha = 1;
        }
        box(ctx, 0, top - 3, w, 3, '#c9a24a');
        ctx.drawImage(stage, 0, floor);
        box(ctx, 0, floor, w, 1, '#d8a56a');
        beam(ctx, w * 0.05, 0, Math.atan2(floor * 0.8, cx - w * 0.05), h, h * 0.13, '#fff3cf', 0.2);
        beam(ctx, w * 0.95, 0, Math.atan2(floor * 0.8, cx - w * 0.95), h, h * 0.13, '#fff3cf', 0.2);

        const talks = (t > 1.1 && t < 3.3) || t > 4.2;
        const mouth = (talks ? [1, 2, 0, 1, 0, 2][Math.floor(t * 9) % 6] : 0) as 0 | 1 | 2;
        const stand = floor + 2 * face;
        const nod = talks && Math.floor(t * 3) % 2 ? face : 0;
        zoomed(ctx, face, cx - (GRID / 2) * face, stand - (GRID + 7) * face + nod, () => leader(ctx, id, mouth, t % 2.3 < 0.12));
        // The lectern, with more microphones than questions
        zoomed(ctx, face, cx, stand, () => {
          box(ctx, -14, -9, 28, 3, '#c98a52');
          box(ctx, -14, -9, 28, 1, '#f0c890');
          for (let r = 0; r < 15; r++) box(ctx, -12 + r * 0.25, -6 + r, 24 - r * 0.5, 1, mix('#7a4a2c', '#2c1a10', r / 16));
          ctx.drawImage(sprite, -FLAG_W / 4, -3, FLAG_W / 2, FLAG_H / 2);
          for (const [dx, up] of [[-8, 5], [-4, 7], [0, 5], [4, 7], [8, 6]]) {
            box(ctx, dx, -9 - up, 1, up, '#2a3140');
            box(ctx, dx - 1, -11 - up, 3, 3, '#12161f');
          }
        });
        // Somebody tries to hold up the corner.
        zoomed(ctx, Math.max(1, face - 1), w * 0.11, stand + 3 * face, () => person(ctx, 0, 0, { coat: '#2b3044', arms: t > 0.9 && (slip < 1 || Math.floor(t * 6) % 2 === 0) }));
        const s = Math.max(1, face - 1);
        for (let i = 0; i < w / (11 * s) + 1; i++) {
          const x = i * 11 * s;
          const y = h - 5 * s + hash(i, 3) * 3 * s;
          const glad = i % 7 === 3 && t > 3.3;
          box(ctx, x - 4 * s, y, 9 * s, h, mix(COATS[(i * 3) % COATS.length], '#04050a', 0.62));
          box(ctx, x - 2 * s, y - 5 * s, 5 * s, 5 * s, mix(['#6b4a3a', '#3a2a26', '#8a8f98'][i % 3], '#04050a', 0.45));
          if (glad) box(ctx, x + (4 + (Math.floor(t * 7) % 2)) * s, y - 5 * s, s * 2, 4 * s, '#caa083');
        }
      },
    };
  },
  sound: () => ({
    music: [
      // A fanfare that means to go on for longer
      ...tune(98, [[0.9, 12, 0.2], [1.1, 12, 0.1], [1.2, 12, 0.2], [1.45, 19, 0.7], [2.2, 17, 0.2], [2.45, 16, 0.2], [2.7, 19, 0.7], [3.5, 16, 0.25], [3.75, 14, 0.25], [4, 11, 0.8]], 0.075, 'square'),
      ...chord(0.9, 98, [0, 12, 16], 1.3), ...chord(2.2, 98, [5, 12, 17], 1.2), ...chord(3.5, 98, [-1, 6, 11], 1.4), ...Array.from({ length: 6 }, (_, i) => hiss(0.1 + i * 0.12, 0.08, 0.08 + i * 0.015, 1200)),
    ],
    noises: [
      gust(0.2, 0.7, 0.14, 300, 900), ...thud(0.85, 0.34), tone(1, 1850, 0.5, 0.035, 'sine', 2300), gust(3.5, 0.7, 0.1, 800, 300), ...claps(3.7, 5, 0.09),
      ...Array.from({ length: 12 }, (_, i) => tone(1.4 + i * 0.16, 150 + ((i * 37) % 50), 0.07, 0.04, 'sawtooth')),
    ],
  }),
};
