import { drawCount, drawDisc, drawPip, drawPlate, plateLook } from './signDraw';
import { PLATES, plateText } from './signs';
import type { ZoneSign } from './signs';
import { makeCanvas } from './util';

/** The signs of the map as pictures for the legend. */

const pictures = new Map<string, string>();

/** A sign as it stands on the map, as a data address for the legend. */
export const signUrl = (s: ZoneSign): string => {
  const plate = PLATES.includes(s.kind);
  const key = `${s.kind}|${plate ? `${plateText(s, false)}${plateLook(s).color}${'rival' in s ? JSON.stringify(s.rival) : ''}` : s.kind === 'ice' ? s.missing : s.kind === 'intent' ? JSON.stringify(s.intent) : s.kind === 'project' ? JSON.stringify(s.project) : ''}`;
  return picture(key, plate ? 58 : 22, plate ? 17 : 22, ctx => {
    if (plate) drawPlate(ctx, { ...s, mine: true }, { x: 0, y: 0, w: 57, h: 17 }, false);
    else drawDisc(ctx, { ...s, mine: true }, 0, 0, 11);
  });
};

export const pipUrl = (s: ZoneSign): string => picture(`pip${s.kind}${JSON.stringify(s)}`, 14, 14, ctx => drawPip(ctx, s, 0, 0, 5));

export const countUrl = (n: number): string => picture(`count${n}`, 18, 18, ctx => drawCount(ctx, n, 0, 0, 8));

/** Drawn at twice the size, so that it stays sharp on a dense screen. */
const picture = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string => {
  const hit = pictures.get(key);
  if (hit) return hit;
  const canvas = makeCanvas(w * 2, h * 2);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(2, 0, 0, 2, w, h);
  draw(ctx);
  const url = canvas.toDataURL();
  pictures.set(key, url);
  return url;
};
