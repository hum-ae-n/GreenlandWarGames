import { factionColor } from '../../ui/factionVisuals';
import type { ZoneGeo } from './geometry';
import { CORNERS, hexPath } from './geometry';
import type { FlashpointMark, SupportMark } from './types';
import { clamp, lerp, mix, rgba } from './util';

/** Pictures of the long game: grand projects, contested objectives and local support. */

export const PRIZE_COLOR = '#ffd24a';

/**
 * A tower that rises floor by floor. Paid floors stand in the builder's colour, the rest is scaffolding.
 * `size` is its height; x and y are the middle of its foot. `paid` may be a fraction while a floor goes up.
 */
export const drawSite = (
  ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, paid: number, stages: number, finished: boolean,
): void => {
  const n = Math.max(1, stages);
  const pad = size * 0.12;
  const floor = (size * (finished ? 0.7 : 0.82)) / n;
  const line = Math.max(1, size * 0.045);
  const wide = (i: number): number => size * (0.66 - (0.3 * i) / n);
  const box = (fill: string, w: number, top: number, h: number): void => {
    ctx.fillStyle = fill;
    ctx.fillRect(x - w / 2, top, w, h);
  };
  box('#07111f', size * 0.92, y - pad - line, pad + line * 2);
  box('#8b9aa9', size * 0.92 - line * 2, y - pad, pad);
  for (let i = 0; i < n; i++) {
    const w = wide(i);
    const full = clamp(paid - i, 0, 1);
    const bottom = y - pad - floor * i;
    if (full < 1) {
      ctx.strokeStyle = 'rgba(226,240,250,0.75)';
      ctx.lineWidth = line;
      ctx.setLineDash([line * 2, line * 1.5]);
      ctx.strokeRect(x - w / 2, bottom - floor, w, floor);
      ctx.setLineDash([]);
    }
    if (full <= 0) continue;
    const h = floor * full;
    box('#07111f', w + line * 2, bottom - h - line, h + line);
    box(color, w, bottom - h, h);
    box(mix(color, '#ffffff', 0.5), w, bottom - h, Math.max(line, h * 0.2));
    // Lit windows
    ctx.fillStyle = finished ? '#fff3c4' : 'rgba(7,17,31,0.55)';
    const pane = Math.max(line, w * 0.13);
    [-0.26, 0.26].forEach(k => ctx.fillRect(x + w * k - pane / 2, bottom - h * 0.55, pane, h * 0.32));
  }
  if (!finished) return;
  const top = y - pad - floor * n;
  box('#07111f', line * 1.6, top - size * 0.2, size * 0.2);
  const s = size * 0.12;
  ctx.fillStyle = PRIZE_COLOR;
  ctx.beginPath();
  ctx.moveTo(x, top - size * 0.2 - s * 1.5);
  ctx.lineTo(x + s, top - size * 0.2);
  ctx.lineTo(x, top - size * 0.2 + s * 1.2);
  ctx.lineTo(x - s, top - size * 0.2);
  ctx.closePath();
  ctx.fill();
};

/** The rim of a contested objective, in the leader's colour, or gold while nobody leads. World units. */
export const drawPrizeRim = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, m: FlashpointMark, now: number, still: boolean, px: number): void => {
  const color = m.leader ? factionColor(m.leader) : PRIZE_COLOR;
  const swell = still ? 0.6 : 0.5 + 0.5 * Math.sin(now / 700);
  hexPath(ctx, geo.c, 0.91);
  ctx.fillStyle = rgba(color, 0.05 + swell * 0.07);
  ctx.fill();
  ctx.strokeStyle = 'rgba(3,9,18,0.8)';
  ctx.lineWidth = Math.max(8, 4.6 * px);
  ctx.stroke();
  ctx.strokeStyle = mix(color, '#ffffff', 0.25);
  ctx.lineWidth = Math.max(4.4, 2.5 * px);
  ctx.stroke();
};

/** Support as a ring that closes round the zone from the top, clockwise, in the campaigner's colour. World units. */
export const drawSupportRing = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, m: SupportMark, now: number, still: boolean, px: number): void => {
  const color = mix(factionColor(m.by), '#ffffff', 0.2);
  const scale = 0.86;
  hexPath(ctx, geo.c, scale);
  ctx.strokeStyle = 'rgba(3,9,18,0.6)';
  ctx.lineWidth = Math.max(8, 4.2 * px);
  ctx.stroke();
  // The first corner is the one that points up, wherever the list begins.
  const top = CORNERS.reduce((best, k, i) => (k.y < CORNERS[best].y ? i : best), 0);
  const step = CORNERS[(top + 1) % 6].x > CORNERS[top].x ? 1 : 5;
  const corner = (i: number): { x: number; y: number } => {
    const k = CORNERS[(top + step * i) % 6];
    return { x: geo.c.x + k.x * scale, y: geo.c.y + k.y * scale };
  };
  const sides = clamp(m.support / 100, 0, 1) * 6;
  ctx.beginPath();
  const start = corner(0);
  ctx.moveTo(start.x, start.y);
  for (let i = 0; i < Math.ceil(sides); i++) {
    const a = corner(i);
    const b = corner(i + 1);
    const u = Math.min(1, sides - i);
    ctx.lineTo(lerp(a.x, b.x, u), lerp(a.y, b.y, u));
  }
  const due = m.support >= 65;
  ctx.globalAlpha = still || !due ? 1 : 0.78 + 0.22 * Math.sin(now / 420);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(5.4, 2.8 * px);
  ctx.stroke();
  ctx.globalAlpha = 1;
};
