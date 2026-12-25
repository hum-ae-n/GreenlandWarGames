import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import type { Fx } from './effects';
import { ring } from './fxKit';
import { hexPath } from './geometry';
import type { ZoneGeo } from './geometry';
import type { Scene } from './scene';
import { drawSprite } from './sprites';
import { dim } from './turnEffects';
import { clamp, easeInOut, easeOut, easeOutBack, hash, lerp, mix, rgba, span } from './util';

/** Effects for zones that are won over: people, flags and a ballot box. No weapons, no smoke. */

type Shape = Omit<Fx, 'ms'>;

const COATS = ['#aebccb', '#93a4b5', '#c3ced8', '#8397aa'];
const SKIN = ['#f0cda8', '#c98f62', '#e2b48a', '#8e5f3f'];

/** One person, 13 units wide. `x` and `y` are the middle of the feet. A supporter wears the colour and waves a flag. */
const person = (ctx: CanvasRenderingContext2D, x: number, y: number, seed: number, color: string | null, wave: number): void => {
  const coat = color ?? COATS[seed % COATS.length];
  ctx.fillStyle = '#07111f';
  ctx.fillRect(x - 7, y - 24, 14, 25);
  ctx.fillStyle = coat;
  ctx.fillRect(x - 5, y - 14, 10, 9);
  ctx.fillStyle = SKIN[seed % SKIN.length];
  ctx.fillRect(x - 4, y - 21, 8, 6);
  ctx.fillStyle = mix(coat, '#07111f', 0.35);
  ctx.fillRect(x - 5, y - 23, 10, 3);
  ctx.fillStyle = '#2c3a4a';
  ctx.fillRect(x - 5, y - 5, 4, 5);
  ctx.fillRect(x + 1, y - 5, 4, 5);
  if (!color || seed % 2 !== 0) return;
  const top = y - 40 + wave;
  ctx.fillStyle = '#07111f';
  ctx.fillRect(x + 6, top - 1, 3, y - 10 - top);
  ctx.fillRect(x + 8, top - 1, 17, 12);
  ctx.fillStyle = color;
  ctx.fillRect(x + 9, top, 15, 5);
  ctx.fillStyle = mix(color, '#ffffff', 0.45);
  ctx.fillRect(x + 9, top + 5, 15, 5);
};

const PEOPLE = 11;
/** Three rows, the hindmost first, so that those in front cover those behind. */
const placeOf = (i: number): { x: number; y: number } => {
  const row = i < 3 ? 0 : i < 7 ? 1 : 2;
  const nth = i - [0, 3, 7][row];
  const inRow = [3, 4, 4][row];
  return { x: (nth - (inRow - 1) / 2) * [40, 37, 35][row] + (row === 1 ? 5 : -4), y: -14 + row * 27 };
};
/** Who changes sides first. */
const RANK = [5, 9, 2, 7, 0, 10, 3, 6, 1, 8, 4];

/** Support as a bar with the count of `needed` marked at its end. */
const meter = (ctx: CanvasRenderingContext2D, x: number, y: number, width: number, share: number, color: string, height = 13): void => {
  ctx.fillStyle = '#07111f';
  ctx.fillRect(x - width / 2 - 3, y - 3, width + 6, height + 6);
  ctx.fillStyle = '#33465a';
  ctx.fillRect(x - width / 2, y, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(x - width / 2, y, width * clamp(share, 0, 1), height);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x - width / 2, y, width * clamp(share, 0, 1), height * 0.3);
};

/** Support moves from one share to another. One by one the people in the square put on the campaigner's colour, or take it off. */
export const supportFx = (geo: ZoneGeo, faction: FactionId, from: number, to: number): Shape => {
  const color = factionColor(faction);
  const bright = mix(color, '#ffffff', 0.25);
  const { c } = geo;
  return {
    area: [c],
    stillAt: 0.8,
    draw(ctx, t, env) {
      const fade = Math.min(span(t, 0, 0.12), 1 - span(t, 0.9, 1));
      const share = lerp(from, to, env.still ? 1 : easeInOut(span(t, 0.18, 0.72)));
      ctx.globalAlpha = fade;
      dim(ctx, geo, 0.72);
      hexPath(ctx, c, 0.94);
      ctx.fillStyle = rgba(color, 0.06 + share * 0.16);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(6, 2.6 * env.px);
      ctx.stroke();
      const won = Math.round(share * PEOPLE);
      const before = Math.round(from * PEOPLE);
      for (let i = 0; i < PEOPLE; i++) {
        const { x, y } = placeOf(i);
        const joined = RANK[i] < won;
        // A small hop for whoever has just changed their mind.
        const fresh = joined !== RANK[i] < before;
        const hop = env.still || !fresh ? 0 : Math.abs(Math.sin(env.ms / 150 + i)) * 5;
        const wave = env.still ? 0 : Math.sin(env.ms / 190 + i * 1.3) * 2;
        person(ctx, c.x + x, c.y + y - hop, i, joined ? bright : null, wave);
      }
      meter(ctx, c.x, c.y + 56, 92, share, bright);
      ctx.globalAlpha = 1;
    },
  };
};

/** The count: votes fall into the box, the old flag comes down, the new one goes up, and the square cheers. */
export const voteFx = (scene: Scene, geo: ZoneGeo, faction: FactionId, previousOwner: FactionId | null): Shape => {
  const color = factionColor(faction);
  const old = previousOwner ? factionColor(previousOwner) : '#8fb2cc';
  const bright = mix(color, '#ffffff', 0.25);
  const { c } = geo;
  const FLIP = 0.56;
  return {
    area: [c],
    stillAt: 0.86,
    begin: () => scene.owners.set(geo.id, previousOwner),
    flipAt: FLIP,
    flip: () => scene.owners.set(geo.id, faction),
    draw(ctx, t, env) {
      const fade = Math.min(span(t, 0, 0.07), 1 - span(t, 0.93, 1));
      const settled = env.still || t >= FLIP;
      const cheer = env.still ? 1 : span(t, FLIP, 0.7);
      ctx.globalAlpha = fade;
      dim(ctx, geo, settled ? 0.42 : 0.72);
      hexPath(ctx, c, 0.95);
      ctx.strokeStyle = settled ? color : old;
      ctx.lineWidth = Math.max(8, 3.4 * env.px);
      ctx.stroke();

      // The flag on its mast behind the crowd
      const mast = c.x + 2;
      const foot = c.y - 26;
      ctx.fillStyle = '#07111f';
      ctx.fillRect(mast - 4, foot - 62, 8, 64);
      ctx.fillStyle = '#d5e1ea';
      ctx.fillRect(mast - 2, foot - 60, 4, 60);
      const down = env.still ? 1 : easeInOut(span(t, 0.42, FLIP));
      const up = env.still ? 1 : easeOutBack(span(t, FLIP, 0.76));
      const flag = up > 0 ? color : old;
      const height = foot - 22 - 34 * (up > 0 ? up : 1 - down);
      const flutter = env.still ? 0 : Math.sin(env.ms / 140) * 2;
      ctx.fillStyle = '#07111f';
      ctx.fillRect(mast + 1, height - 3, 46, 27);
      ctx.fillStyle = flag;
      ctx.fillRect(mast + 3, height - 1, 20, 23);
      ctx.fillRect(mast + 23, height - 1 + flutter, 21, 23);
      ctx.fillStyle = mix(flag, '#ffffff', 0.5);
      ctx.fillRect(mast + 3, height + 6, 20, 7);
      ctx.fillRect(mast + 23, height + 6 + flutter, 21, 7);

      // People on both sides of the box. They take the winner's colour from the box outwards.
      for (let i = 0; i < 10; i++) {
        const side = i % 2 ? 1 : -1;
        const nth = Math.floor(i / 2);
        const x = c.x + side * (38 + (nth % 3) * 19);
        const y = c.y + 14 + (nth > 2 ? 28 : 0) + (nth % 2) * 5;
        const joined = settled && cheer * 6 >= nth;
        const hop = env.still || !joined ? 0 : Math.abs(Math.sin(env.ms / 165 + i * 0.9)) * 8;
        person(ctx, x, y - hop, i * 2, joined ? bright : null, env.still ? 0 : Math.sin(env.ms / 170 + i) * 2);
      }

      // Ballots fall into the box until the count is in.
      const shut = env.still ? 1 : span(t, 0.38, 0.44);
      if (!env.still && shut < 1) {
        for (let i = 0; i < 4; i++) {
          const u = (env.ms / 520 + i * 0.25) % 1;
          ctx.fillStyle = '#07111f';
          ctx.fillRect(c.x - 9 + (hash(i, 7) - 0.5) * 12 * (1 - u), c.y - 28 + u * 34, 18, 13);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(c.x - 7 + (hash(i, 7) - 0.5) * 12 * (1 - u), c.y - 26 + u * 34, 14, 9);
        }
      }
      drawSprite(ctx, 'ballot', settled ? color : undefined, c.x, c.y + 24, 58);

      // Paper in the air
      if (!env.still && settled) {
        const u = span(t, FLIP, 0.95);
        ring(ctx, c, 40 + easeOut(u) * 150, color, (1 - u) * 0.9, 8 * (1 - u) + 1);
        for (let i = 0; i < 34; i++) {
          const x = c.x + (hash(i, 21) - 0.5) * 160 + Math.sin(env.ms / 260 + i) * 6;
          const y = c.y - 78 + ((hash(i, 22) + u * 1.15) % 1) * 150;
          ctx.globalAlpha = fade * Math.min(1, u * 6) * (1 - span(u, 0.8, 1));
          ctx.fillStyle = [bright, '#ffffff', mix(color, '#ffffff', 0.6)][i % 3];
          ctx.fillRect(x, y, 6, 3 + (Math.sin(env.ms / 120 + i) + 1) * 2);
        }
      }
      ctx.globalAlpha = 1;
    },
  };
};
