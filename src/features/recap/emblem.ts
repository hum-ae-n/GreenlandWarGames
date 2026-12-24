import type { FactionId } from '../../types/game';
import { drawSign } from '../../ui/factionSigns';
import { factionColor } from '../../ui/factionVisuals';
import { TAU, mix } from '../map/util';

const hexagon = (ctx: CanvasRenderingContext2D, r: number): void => {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(Math.cos((i * TAU) / 6) * r, Math.sin((i * TAU) / 6) * r);
  ctx.closePath();
};

/** A hexagonal badge in the colour of a power. Without a power it is grey with a bare field. */
export const drawEmblem = (ctx: CanvasRenderingContext2D, faction: FactionId | null, x: number, y: number, radius: number): void => {
  const color = factionColor(faction);
  ctx.save();
  ctx.translate(x, y);
  hexagon(ctx, radius);
  ctx.fillStyle = '#060d18';
  ctx.fill();
  const g = ctx.createLinearGradient(0, -radius, 0, radius);
  g.addColorStop(0, mix(color, '#0a1626', 0.45));
  g.addColorStop(1, mix(color, '#0a1626', 0.78));
  hexagon(ctx, radius * 0.93);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = radius * 0.07;
  ctx.stroke();
  hexagon(ctx, radius * 0.8);
  ctx.strokeStyle = mix(color, '#0a1626', 0.4);
  ctx.lineWidth = radius * 0.025;
  ctx.stroke();
  ctx.scale(radius * 0.62, radius * 0.62);
  ctx.fillStyle = mix(color, '#ffffff', 0.72);
  if (faction) drawSign(ctx, faction);
  ctx.restore();
};
