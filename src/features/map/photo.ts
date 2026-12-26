import type { GameState } from '../../types/game';
import { RULES } from '../../game/rules';
import type { PictureParts } from './engine';
import { drawLabels } from './labels';
import type { Look } from './looks';
import { drawMarks } from './marks';
import { drawStatic } from './staticLayer';
import type { Shown } from './types';
import { makeCanvas } from './util';

/** The least width of a picture taken on a computer, and the least length of the long side on a phone. */
const LEAST = 1920;
const WIDE_FROM = 768;
/** Phones refuse canvases above about 16 million pixels. */
const MOST_PIXELS = 16e6;

/** Height of the line under the picture, in screen pixels. */
export const CAPTION_H = 30;

export interface PhotoCaption {
  left: string;
  middle: string;
  /** For a picture with no room for the whole of it. */
  short: string;
  right: string;
}

export const captionOf = ({ turn, season, year }: GameState): PhotoCaption => ({
  left: 'Arctic Dominion',
  middle: `Turn ${turn} of ${RULES.maxTurns}, ${season} ${year}`,
  short: `Turn ${turn} of ${RULES.maxTurns}`,
  right: 'Satire',
});

/** Picture pixels per screen pixel. */
export const photoScale = (w: number, h: number, pixelRatio: number): number => {
  const wanted = Math.max(1, pixelRatio, LEAST / (w >= WIDE_FROM ? w : Math.max(w, h)));
  return Math.min(wanted, Math.sqrt(MOST_PIXELS / (w * h)));
};

/** The line at the bottom. Drawn by the same code on screen and in the file, in screen pixels. */
export const drawCaption = (ctx: CanvasRenderingContext2D, w: number, y: number, { left, middle, short, right }: PhotoCaption): void => {
  const pad = 14;
  const mid = y + CAPTION_H / 2 + 0.5;
  ctx.fillStyle = '#060d18';
  ctx.fillRect(0, y, w, CAPTION_H);
  ctx.fillStyle = '#6cc6ff';
  ctx.fillRect(0, y, w, 1.5);
  ctx.textBaseline = 'middle';
  const face = (weight: number): string => `${weight} 13px system-ui, 'Segoe UI', Roboto, sans-serif`;
  ctx.font = face(800);
  ctx.fillStyle = '#e6eef8';
  ctx.textAlign = 'left';
  ctx.fillText(left, pad, mid);
  const taken = pad * 2 + ctx.measureText(left).width;
  ctx.font = face(500);
  ctx.fillStyle = '#9fb3cc';
  ctx.textAlign = 'center';
  ctx.fillText(ctx.measureText(middle).width / 2 > w / 2 - taken ? short : middle, w / 2, mid);
  ctx.textAlign = 'right';
  ctx.fillText(right, w - pad, mid);
};

/** The dark corners and the lines that a style sheet draws on screen: clear up to 58% of the way to a corner. */
const drawGlass = (ctx: CanvasRenderingContext2D, w: number, h: number, { glass: { corner, lines } }: Look): void => {
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, h / w);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w * Math.SQRT1_2);
  g.addColorStop(0.58, corner.replace(/[\d.]+\)$/, '0)'));
  g.addColorStop(1, corner);
  ctx.fillStyle = g;
  ctx.fillRect(-w / 2, -w / 2, w, w);
  ctx.restore();
  if (!lines) return;
  ctx.fillStyle = lines.color;
  for (let y = h - 1; y > 0; y -= lines.every) ctx.fillRect(0, y, w, 1);
};

/** The map as it is on screen, drawn anew at the size of the picture so that every name stays sharp. */
export const drawPhoto = (parts: PictureParts, show: Shown, caption: PhotoCaption, scale: number): HTMLCanvasElement => {
  const { scene, camera: cam, backdrop, ambient, marks, effects } = parts;
  const { w, h } = cam;
  const canvas = makeCanvas(w * scale, h * scale, 'memory', false);
  const ctx = canvas.getContext('2d');
  const layer = makeCanvas(w * scale, h * scale);
  const pen = layer.getContext('2d');
  if (!ctx || !pen) throw new Error('No room for a picture of this size.');

  // Everything below works in screen pixels.
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = scene.look.deep;
  ctx.fillRect(0, 0, w, h);
  const put = (from: HTMLCanvasElement, smooth: boolean): void => {
    ctx.imageSmoothingEnabled = smooth;
    ctx.drawImage(from, 0, 0, w, h);
  };

  backdrop.drawGround(ctx, cam);
  drawStatic(pen, scene, cam, scale, show);
  put(layer, true);
  backdrop.drawSky(ctx, cam);

  // Water, ships and outlines are drawn coarse on screen too: that is their look.
  const coarse = makeCanvas(w, h);
  const live = coarse.getContext('2d');
  if (live) {
    ambient.draw(live, cam, 1, parts.now, parts.still);
    drawMarks(live, scene, cam, 1, parts.now, parts.still, marks);
    put(coarse, false);
  }

  drawLabels(pen, scene, cam, scale, marks, show);
  put(layer, true);
  if (effects) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(effects, effects.offsetLeft, effects.offsetTop, effects.offsetWidth, effects.offsetHeight);
  }
  drawGlass(ctx, w, h, scene.look);
  drawCaption(ctx, w, h - CAPTION_H, caption);
  // Gives the memory back at once instead of waiting for collection.
  layer.width = layer.height = 0;
  coarse.width = coarse.height = 0;
  return canvas;
};

const toPng = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise(resolve => canvas.toBlob(resolve, 'image/png'));

export interface Photo {
  blob: Blob;
  w: number;
  h: number;
}

/** A PNG of the map. Tries again at the size of the screen when the device has no room for the large one. */
export const takePhoto = async (parts: PictureParts, show: Shown, caption: PhotoCaption): Promise<Photo> => {
  const { w, h } = parts.camera;
  const best = photoScale(w, h, window.devicePixelRatio || 1);
  for (const scale of best > 1 ? [best, 1] : [best]) {
    try {
      const canvas = drawPhoto(parts, show, caption, scale);
      const size = { w: canvas.width, h: canvas.height };
      const blob = await toPng(canvas);
      canvas.width = canvas.height = 0;
      if (blob) return { blob, ...size };
    } catch {
      // The smaller size is next.
    }
  }
  throw new Error('The picture could not be made.');
};
