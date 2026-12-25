import { factionColor } from '../../ui/factionVisuals';
import type { FactionId } from '../../types/game';
import { ring } from './fxKit';
import { TAU, easeOut, makeCanvas, mix, rgba } from './util';
import type { Vec } from './util';

/**
 * Where the player's next step is. The only mark that stands up from the map: a beam of light over the zone, a ring that runs
 * outwards on the ground, and an arrow that comes down between the upper edge and the name. World units, under the names.
 */

/** An arrow head that points down, `y` is its tip. */
const arrow = (ctx: CanvasRenderingContext2D, x: number, y: number, half: number, fill: string, edge: number): void => {
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(x - half, y - half * 0.62);
  ctx.lineTo(x, y - half * 0.28);
  ctx.lineTo(x + half, y - half * 0.62);
  [[edge * 2, 'rgba(3,9,18,0.92)'], [0, fill]].forEach(([more, style]) => {
    ctx.lineWidth = half * 0.5 + (more as number);
    ctx.strokeStyle = style as string;
    ctx.stroke();
  });
};

const BEAM = { w: 72, h: 144 };
let beam: { color: string; canvas: HTMLCanvasElement } | null = null;

/** Painted once. A gradient in every frame would cost more than all the other marks together. */
const beamOf = (color: string): HTMLCanvasElement => {
  if (beam?.color === color) return beam.canvas;
  const canvas = makeCanvas(BEAM.w, BEAM.h);
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, BEAM.h, 0, 0);
  g.addColorStop(0, rgba(color, 0.6));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  [36, 12].forEach(half => {
    ctx.beginPath();
    ctx.moveTo(36 - half / 2, BEAM.h);
    ctx.lineTo(36 - half, 0);
    ctx.lineTo(36 + half, 0);
    ctx.lineTo(36 + half / 2, BEAM.h);
    ctx.fill();
  });
  beam = { color, canvas };
  return canvas;
};

/** The first zone has it all. The second and the third have the arrow alone, half as large and at rest. */
export const drawNextStep = (ctx: CanvasRenderingContext2D, c: Vec, first: boolean, me: FactionId, now: number, still: boolean, px: number): void => {
  const bright = mix(factionColor(me), '#ffffff', 0.45);
  // On a small map the arrows are larger.
  const size = px > 1.7 ? 1.35 : 1;
  const edge = Math.max(4, 2.2 * px);
  if (!first) {
    arrow(ctx, c.x, c.y - 62, 20 * size, bright, edge * 0.7);
    return;
  }
  // One slow round in two seconds.
  const beat = still ? 0.45 : (now / 2000) % 1;
  ring(ctx, c, 26 + easeOut(beat) * 54, bright, 1 - beat, Math.max(4, 2 * px));
  ctx.drawImage(beamOf(bright), c.x - 36, c.y - 62 - BEAM.h);
  // It drops, and rises again without a hurry.
  const tip = c.y - 60 - (still ? 0 : Math.abs(Math.sin(beat * TAU)) * 9);
  arrow(ctx, c.x, tip - 21 * size, 34 * size, bright, edge);
  arrow(ctx, c.x, tip, 34 * size, '#ffffff', edge);
};
