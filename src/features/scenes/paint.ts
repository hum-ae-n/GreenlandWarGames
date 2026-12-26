// Things that several scenes draw. All of it on the coarse grid, and all of it from nothing at any moment.
import { factionColor } from '../../ui/factionVisuals';
import type { FactionId } from '../../types/game';
import { hash, mix } from '../map/util';
import { wave } from '../title/ice';
import { box } from '../ending/kit';
import type { Ctx } from '../ending/kit';

/** How many picture points a point of a figure takes, so that it is as large on a phone as on a desk. */
export const sizeFor = (w: number, h: number, wide: number, tall: number): number => Math.max(1, Math.floor(Math.min(w / wide, h / tall)));

/** Where water or floor begins. On an upright phone the picture is tall and the words take the lower part. */
export const horizon = (w: number, h: number): number => Math.round(h * (h > w ? 0.42 : 0.5));

/** Long streaks on the water that get larger as they come closer. */
export const ripples = (ctx: Ctx, t: number, w: number, from: number, h: number, light: string, power = 1): void => {
  for (let i = 0; i < 90; i++) {
    const near = hash(i, 51) ** 1.4;
    const x = (hash(i, 52) * (w + 60) + t * (3 + near * 8)) % (w + 60) - 30;
    ctx.globalAlpha = power * (0.12 + 0.28 * Math.abs(Math.sin(t * 0.8 + i)));
    box(ctx, x, from + 2 + near * (h - from - 3), 3 + near * 16, 1, light);
  }
  ctx.globalAlpha = 1;
};

export const foam = (ctx: Ctx, t: number, x: number, y: number, w: number): void => {
  for (let i = 0; i < w; i += 3) {
    const n = wave(i * 0.4 + t * 3);
    if (n > 0.35) box(ctx, x + i, y - (n > 0.75 ? 1 : 0), 3, 1, n > 0.6 ? '#e4f3fa' : '#94bed2');
  }
};

/** A head that comes out of the water to see what the noise is. up runs from 0 to 1. */
export const seal = (ctx: Ctx, t: number, x: number, y: number, up: number): void => {
  const top = Math.round(8 * up);
  if (top < 1) return;
  const rows = ['..####..', '.######.', '.#o##o#.', '.######.', '.##nn##.', '########', '########', '########'];
  rows.slice(0, top).forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    const shut = ch === 'o' && t % 1.9 < 0.12;
    box(ctx, x + c, y - top + r, 1, 1, ch === 'o' && !shut ? '#0a0f18' : ch === 'n' ? '#20242e' : r < 2 ? '#8b98a6' : '#647283');
  }));
  box(ctx, x - 3, y, 14, 1, '#d8ecf6');
};

/** A telephone, 30 points wide and 17 tall. ring lifts the receiver. */
export const telephone = (ctx: Ctx, t: number, ring: boolean): void => {
  const shake = ring ? Math.floor(t * 22) % 2 : 0;
  box(ctx, 3, 7, 24, 9, '#a3282a');
  box(ctx, 1, 13, 28, 4, '#7a1c20');
  box(ctx, 5, 5, 20, 3, '#c23a36');
  for (let i = 0; i < 9; i++) box(ctx, 11 + (i % 3) * 3, 9 + Math.floor(i / 3) * 2, 2, 1, '#f0d9c8');
  const y = ring ? -1 - shake : 0;
  box(ctx, 1, 1 + y, 28, 3, '#c23a36');
  box(ctx, 1, 2 + y, 7, 4, '#a3282a');
  box(ctx, 22, 2 + y, 7, 4, '#a3282a');
  box(ctx, 2, 1 + y, 26, 1, '#e8776a');
  box(ctx, 25, 11, 2, 2, ring && Math.floor(t * 5) % 2 === 0 ? '#ffe08a' : '#4a1214');
};

const HAIR = ['#2a2230', '#8a8f98', '#5a3d2a', '#d8dce2'];
const SKIN = ['#e3b796', '#c99572', '#8f6248', '#f0c9a8'];

/** Somebody in a suit seen from the waist up, 13 points wide, cut off at y. look turns the face: -1 left, 1 right. */
export const bust = (ctx: Ctx, x: number, y: number, coat: string, who: number, look: -1 | 0 | 1 = 0, nod = 0): void => {
  box(ctx, x - 6, y - 9, 13, 9, coat);
  box(ctx, x - 5, y - 10, 11, 1, mix(coat, '#ffffff', 0.2));
  box(ctx, x - 1, y - 9, 3, 6, '#eef2f6');
  box(ctx, x, y - 8, 1, 5, mix(coat, '#c8393c', 0.6));
  const at = x + look;
  box(ctx, at - 2, y - 17 + nod, 6, 7, SKIN[who % 4]);
  box(ctx, at - 3, y - 19 + nod, 8, 3, HAIR[(who * 3) % 4]);
  if (look !== 0) box(ctx, look > 0 ? at - 3 : at + 4, y - 17 + nod, 1, 4, HAIR[(who * 3) % 4]);
  if (look <= 0) box(ctx, at - 1, y - 14 + nod, 1, 1, '#1a1a24');
  if (look >= 0) box(ctx, at + 2, y - 14 + nod, 1, 1, '#1a1a24');
};

/** The coat of somebody who works for a power. */
export const coatOf = (faction: FactionId): string => mix(factionColor(faction), '#141b2e', 0.55);
