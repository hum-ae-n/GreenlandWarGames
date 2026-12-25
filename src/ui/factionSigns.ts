import type { FactionId } from '../types/game';

const TAU = Math.PI * 2;

/** A sign for each power, drawn on a field of -1 to 1. Signs only: no flags, no faces. */
type Sign = (ctx: CanvasRenderingContext2D) => void;

const star = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, points = 5, inner = 0.4): void => {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const k = i % 2 ? r * inner : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
};

const shape = (ctx: CanvasRenderingContext2D, points: number[]): void => {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fill();
};

const SIGNS: Record<FactionId, Sign> = {
  // A star over two waves
  usa: ctx => {
    star(ctx, 0, -0.16, 0.6);
    [0.52, 0.72].forEach(y => ctx.fillRect(-0.5, y - 0.05, 1, 0.1));
  },
  // The bow of an icebreaker
  russia: ctx => {
    shape(ctx, [-0.62, -0.05, 0.62, -0.05, 0.3, 0.45, 0, 0.62, -0.3, 0.45]);
    shape(ctx, [-0.3, -0.36, 0.3, -0.36, 0.3, -0.14, -0.3, -0.14]);
    shape(ctx, [-0.09, -0.68, 0.09, -0.68, 0.09, -0.44, -0.09, -0.44]);
  },
  // A watchtower on a long wall
  china: ctx => {
    shape(ctx, [-0.34, 0.06, -0.26, -0.42, 0.26, -0.42, 0.34, 0.06]);
    [-0.36, -0.08, 0.2].forEach(x => ctx.fillRect(x, -0.62, 0.16, 0.16));
    ctx.fillRect(-0.36, -0.5, 0.72, 0.1);
    [-0.72, -0.48, 0.32, 0.56].forEach(x => ctx.fillRect(x, 0.02, 0.16, 0.14));
    ctx.fillRect(-0.72, 0.14, 1.44, 0.4);
  },
  // A ring of twelve
  eu: ctx => {
    for (let i = 0; i < 12; i++) star(ctx, Math.sin((i * TAU) / 12) * 0.56, -Math.cos((i * TAU) / 12) * 0.56, 0.15);
  },
  // A leaf
  canada: ctx => shape(ctx, [
    0, -0.7, 0.14, -0.42, 0.32, -0.5, 0.26, -0.14, 0.48, -0.3, 0.54, -0.14, 0.7, -0.14, 0.58, 0.1, 0.34, 0.26, 0.36, 0.4, 0.05, 0.36,
    0.05, 0.7, -0.05, 0.7, -0.05, 0.36, -0.36, 0.4, -0.34, 0.26, -0.58, 0.1, -0.7, -0.14, -0.54, -0.14, -0.48, -0.3, -0.26, -0.14, -0.32, -0.5, -0.14, -0.42,
  ]),
  // The sun on the edge of the inland ice
  denmark: ctx => {
    ctx.beginPath();
    ctx.arc(0, 0.04, 0.46, Math.PI, TAU);
    ctx.fill();
    ctx.fillRect(-0.68, 0.14, 1.36, 0.12);
    ctx.fillRect(-0.5, 0.36, 1, 0.1);
    ctx.fillRect(-0.3, 0.56, 0.6, 0.09);
  },
  // Two mountains over a fjord
  norway: ctx => {
    shape(ctx, [-0.68, 0.34, -0.2, -0.56, 0.06, -0.06, 0.24, -0.34, 0.68, 0.34]);
    ctx.fillRect(-0.5, 0.48, 1, 0.1);
  },
  // A compass
  nato: ctx => star(ctx, 0, 0, 0.72, 4, 0.26),
  // Stacked stones that show the way
  indigenous: ctx => {
    ctx.fillRect(-0.16, -0.66, 0.32, 0.24);
    ctx.fillRect(-0.56, -0.36, 1.12, 0.2);
    ctx.fillRect(-0.28, -0.1, 0.56, 0.2);
    ctx.fillRect(-0.4, 0.16, 0.24, 0.46);
    ctx.fillRect(0.16, 0.16, 0.24, 0.46);
  },
};

/** Draws the sign of a power on a field of -1 to 1, in the current fill colour. The caller sets place and size. */
export const drawSign = (ctx: CanvasRenderingContext2D, faction: FactionId): void => SIGNS[faction](ctx);
