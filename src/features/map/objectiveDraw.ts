import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import type { IntentKind } from '../../game/rivalMind';
import type { ZoneGeo } from './geometry';
import { CORNERS, hexPath } from './geometry';
import { drawSprite } from './sprites';
import type { SpriteName } from './sprites';
import type { FlashpointMark, IntentMark, ProjectMark, SupportMark } from './types';
import { TAU, clamp, lerp, mix, rgba } from './util';

/** Pictures of the long game: rivals' intents, grand projects and contested objectives. */

export const PRIZE_COLOR = '#ffd24a';

export const INTENT_ICONS: Record<IntentKind, SpriteName> = {
  expand: 'flag', strike: 'strike', build: 'hammer', fortify: 'shield', court: 'talk',
  pressure: 'squeeze', invest: 'coin', project: 'crane', contest: 'cup', campaign: 'ballot', consolidate: 'hold',
};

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

/** A project on the map: its tower on a small dark plate, so that it stands out from units and ice. */
export const drawProjectMark = (ctx: CanvasRenderingContext2D, m: ProjectMark, x: number, y: number, r: number): void => {
  const size = clamp(r * 0.46, 19, 62);
  const color = factionColor(m.faction);
  ctx.fillStyle = 'rgba(4,10,20,0.72)';
  ctx.fillRect(x - size * 0.56, y - size * 0.72, size * 1.12, size * 1.3);
  ctx.fillStyle = m.finished ? PRIZE_COLOR : color;
  ctx.fillRect(x - size * 0.56, y + size * 0.52, size * 1.12, Math.max(2, size * 0.07));
  drawSite(ctx, x, y + size * 0.46, size, color, m.paid, m.stages, m.finished);
};

const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";

/** What a rival is up to. A firm ring for a known zone, a broken one with a question mark for a rough idea. */
export const drawIntentMark = (ctx: CanvasRenderingContext2D, m: IntentMark, x: number, y: number, r: number): void => {
  const radius = clamp(r * 0.2, 10, 25);
  const color = factionColor(m.by);
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = mix(color, '#050d18', 0.8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(3,9,18,0.9)';
  ctx.lineWidth = Math.max(3.5, radius * 0.34);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, radius * 0.2);
  if (!m.exact) ctx.setLineDash([radius * 0.55, radius * 0.36]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawSprite(ctx, INTENT_ICONS[m.kind], color, x, y, radius * 1.24);
  if (m.exact) return;
  const s = Math.max(12, radius * 0.95);
  ctx.font = `900 ${s}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(3,9,18,0.95)';
  ctx.lineWidth = s * 0.34;
  ctx.strokeText('?', x + radius * 0.92, y - radius * 0.62);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('?', x + radius * 0.92, y - radius * 0.62);
};

/** The clock of a contested objective: a cup, the turns left and whose lead it is. Stands on the upper edge of the zone. */
export const drawPrizeClock = (ctx: CanvasRenderingContext2D, m: FlashpointMark, x: number, y: number, r: number): void => {
  const size = clamp(r * 0.17, 12, 20);
  const color = m.leader ? factionColor(m.leader) : PRIZE_COLOR;
  const code = m.leader && r > 58 ? ` ${FACTION_VISUALS[m.leader].code}` : '';
  const text = `${m.turnsLeft}${code}`;
  ctx.font = `800 ${size}px ${FONT}`;
  const w = ctx.measureText(text).width + size * 2.15;
  const h = size * 1.55;
  ctx.fillStyle = 'rgba(3,9,18,0.95)';
  ctx.fillRect(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = mix(color, '#050d18', 0.82);
  ctx.fillRect(x - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4);
  drawSprite(ctx, 'cup', undefined, x - w / 2 + size * 0.95, y, size * 1.05);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x - w / 2 + size * 1.7, y + 0.5);
};

/** The rim of a contested objective, in the leader's colour, or gold while nobody leads. World units. */
export const drawPrizeRim = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, m: FlashpointMark, now: number, still: boolean, px: number): void => {
  const color = m.leader ? factionColor(m.leader) : PRIZE_COLOR;
  const swell = still ? 0.6 : 0.5 + 0.5 * Math.sin(now / 700);
  hexPath(ctx, geo.c, 0.91);
  ctx.fillStyle = rgba(color, 0.05 + swell * 0.07);
  ctx.fill();
  ctx.strokeStyle = 'rgba(3,9,18,0.8)';
  ctx.lineWidth = Math.max(11, 6 * px);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(6, 3.4 * px);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(1.6, px);
  ctx.stroke();
};

/** Support as a ring that closes round the zone from the top, clockwise, in the campaigner's colour. World units. */
export const drawSupportRing = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, m: SupportMark, now: number, still: boolean, px: number): void => {
  const color = mix(factionColor(m.by), '#ffffff', 0.2);
  const scale = 0.8;
  hexPath(ctx, geo.c, scale);
  ctx.strokeStyle = 'rgba(3,9,18,0.78)';
  ctx.lineWidth = Math.max(11, 5.6 * px);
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
  ctx.lineWidth = Math.max(7, 3.4 * px);
  ctx.stroke();
  ctx.globalAlpha = 1;
};

/** The plate under a zone that is being won over: who, how far, and the first turn it could vote. Stands on the lower edge. */
export const drawSupportPlate = (ctx: CanvasRenderingContext2D, all: SupportMark[], x: number, y: number, r: number): void => {
  const [m] = all;
  const small = r < 50;
  const size = clamp(r * 0.15, 10, 17);
  const color = mix(factionColor(m.by), '#ffffff', 0.12);
  const more = all.length > 1 ? ` +${all.length - 1}` : '';
  const text = `${m.support}%${m.voteTurn === null ? '' : ` T${m.voteTurn}`}${small ? '' : more}`;
  ctx.font = `800 ${size}px ${FONT}`;
  const w = ctx.measureText(text).width + size * 2;
  const h = size * 1.55;
  ctx.fillStyle = 'rgba(3,9,18,0.95)';
  ctx.fillRect(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4);
  ctx.fillStyle = mix(color, '#050d18', 0.8);
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y + h / 2 - 3, (w * clamp(m.support, 0, 100)) / 100, 3);
  if (m.mine) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
  }
  drawSprite(ctx, 'ballot', color, x - w / 2 + size * 0.85, y - 1, size * 1.05);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x - w / 2 + size * 1.6, y);
};
