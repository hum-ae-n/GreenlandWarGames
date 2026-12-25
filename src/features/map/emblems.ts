import type { FactionId } from '../../types/game';
import { drawSign } from '../../ui/factionSigns';
import { factionColor } from '../../ui/factionVisuals';
import { hexPath } from './geometry';
import { makeCanvas, mix } from './util';

const SIZE = 60;
const cache = new Map<FactionId, string>();

/** A small hex in the colour of a power with its sign on it, as a data address for HTML images. */
export const emblemUrl = (faction: FactionId): string => {
  const hit = cache.get(faction);
  if (hit) return hit;
  const canvas = makeCanvas(SIZE, SIZE);
  const ctx = canvas.getContext('2d')!;
  const color = factionColor(faction);
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.scale(SIZE / 200, SIZE / 200);
  hexPath(ctx, { x: 0, y: 0 }, 0.94);
  ctx.fillStyle = mix(color, '#050d18', 0.62);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.scale(78, 78);
  ctx.fillStyle = '#ffffff';
  drawSign(ctx, faction);
  const url = canvas.toDataURL();
  cache.set(faction, url);
  return url;
};
