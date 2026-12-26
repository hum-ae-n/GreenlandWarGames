import type { LandmarkId } from '../../game/landmarks';
import type { FactionId } from '../../types/game';
import { drawLandmark } from '../landmarks/art';
import { makeCanvas } from './util';

/** Draws the buildings on the map. Fetched late, see landmarkArt.ts. */

export interface BuildingLook {
  winter: boolean;
  owner: FactionId | null;
}

const kept = new Map<string, HTMLCanvasElement>();

const picture = (id: LandmarkId, size: 16 | 32, { winter, owner }: BuildingLook): HTMLCanvasElement => {
  const key = `${id}|${size}|${winter}|${owner}`;
  let canvas = kept.get(key);
  if (!canvas) {
    canvas = makeCanvas(size, size);
    drawLandmark(canvas.getContext('2d')!, id, size / 2, size, size, { winter, owner: owner ?? undefined });
    kept.set(key, canvas);
  }
  return canvas;
};

/** From this many pixels on the larger picture is used. */
const LARGE_FROM = 64;

/**
 * Draws a building with its foot at x, y, at most `most` wide. `scale` is how many pixels of the canvas a unit has: every pixel
 * of the picture then covers a whole number of them.
 */
export const drawBuilding = (
  ctx: CanvasRenderingContext2D, id: LandmarkId, x: number, y: number, most: number, look: BuildingLook, scale = 0,
): void => {
  const size = most * (scale || 1) >= LARGE_FROM ? 32 : 16;
  const canvas = picture(id, size, look);
  const w = scale ? (Math.max(1, Math.floor((most * scale) / size + 0.02)) * size) / scale : most;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, x - w / 2, y - w, w, w);
};

/** For the legend. */
export const buildingUrl = (id: LandmarkId, look: BuildingLook): string => picture(id, 32, look).toDataURL();
