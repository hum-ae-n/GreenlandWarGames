import { FACTION_VISUALS, factionColor } from '../../ui/factionVisuals';
import { TAU, clamp, lerp } from '../map/util';
import { DEEP, DIM, INK, setFont } from './draw';
import type { Rect } from './draw';
import { MAJORS } from './record';
import type { MatchRecord } from './record';

/**
 * The points of the major powers up to a moment of the match. `pos` counts entries of record.turns and may lie between two.
 * Every line carries its code and its points at its end, so the colours never have to be told apart.
 */
export const drawRace = (ctx: CanvasRenderingContext2D, r: Rect, record: MatchRecord, pos: number, size: number): void => {
  const { turns } = record;
  const last = turns.length - 1;
  const at = clamp(pos, 0, last);
  const all = turns.flatMap(t => MAJORS.map(f => t.points[f] ?? 0));
  const top = Math.max(50, ...all) * 1.06;
  const low = Math.min(0, ...all);
  setFont(ctx, size, 800);
  const labels = ctx.measureText('US 0000').width + size * 0.9;
  // Numbers of the scale stand in a gutter of their own, where no line crosses them.
  const gutter = size * 2.3;
  const inner: Rect = { x: r.x + gutter, y: r.y + size * 0.6, w: r.w - labels - gutter, h: r.h - size * 2.3 };
  const px = (i: number): number => inner.x + (inner.w * i) / Math.max(1, last);
  const py = (v: number): number => inner.y + inner.h * (1 - (v - low) / (top - low));

  // Two quiet lines for scale and the turns underneath.
  ctx.strokeStyle = 'rgba(190,215,240,0.16)';
  ctx.lineWidth = 1;
  const step = [50, 100, 200, 250, 500, 1000, 2000, 5000].find(s => top / s <= 3.4) ?? 10000;
  setFont(ctx, size * 0.78, 600);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(169,187,209,0.9)';
  ctx.textAlign = 'right';
  for (let v = 0; v < top; v += step) {
    const y = Math.round(py(v)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(inner.x, y);
    ctx.lineTo(inner.x + inner.w, y);
    ctx.stroke();
    ctx.fillText(String(v), inner.x - size * 0.45, y + size * 0.27);
  }
  const foot = r.y + r.h - size * 0.25;
  ctx.textAlign = 'left';
  ctx.fillText('Points', r.x, foot);
  ctx.textAlign = 'right';
  ctx.fillText(`Turn ${turns[last].turn}`, inner.x + inner.w, foot);

  const turning = turns.findIndex(t => t.turn === record.turningPoint?.turn);
  if (turning > 0 && at >= turning - 0.01) {
    const x = px(turning);
    ctx.strokeStyle = 'rgba(255,217,122,0.55)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, inner.y);
    ctx.lineTo(x, inner.y + inner.h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const whole = Math.floor(at);
  const heads = MAJORS.map(faction => {
    const value = (i: number): number => turns[Math.min(last, i)].points[faction] ?? 0;
    const now = lerp(value(whole), value(whole + 1), at - whole);
    ctx.beginPath();
    for (let i = 0; i <= whole; i++) ctx.lineTo(px(i), py(value(i)));
    ctx.lineTo(px(at), py(now));
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = DEEP;
    ctx.lineWidth = faction === record.faction ? 6.5 : 5;
    ctx.stroke();
    ctx.strokeStyle = factionColor(faction);
    ctx.lineWidth = faction === record.faction ? 3.4 : 2.2;
    ctx.stroke();
    return { faction, now, y: py(now), label: 0 };
  });

  // Labels keep their order and push each other apart.
  const gap = size * 1.14;
  const order = [...heads].sort((a, b) => a.y - b.y);
  order.forEach((h, i) => { h.label = Math.max(h.y, i > 0 ? order[i - 1].label + gap : r.y + size * 0.6); });
  // The lowest one stays above the line that says "Turn 20".
  const under = r.y + r.h - size * 1.65;
  for (let i = order.length - 1; i >= 0; i--)
    order[i].label = Math.min(order[i].label, i === order.length - 1 ? under : order[i + 1].label - gap);
  heads.forEach(({ faction, now, y, label }) => {
    const x = px(at);
    const color = factionColor(faction);
    ctx.beginPath();
    ctx.arc(x, y, size * 0.34, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = DEEP;
    ctx.lineWidth = 2;
    ctx.stroke();
    const tx = x + size * 0.85;
    ctx.fillStyle = color;
    ctx.fillRect(tx - size * 0.3, label - size * 0.38, size * 0.18, size * 0.76);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    setFont(ctx, size, faction === record.faction ? 800 : 700);
    const text = `${FACTION_VISUALS[faction].code} ${Math.round(now)}`;
    ctx.strokeStyle = 'rgba(6,13,24,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeText(text, tx, label);
    ctx.fillStyle = faction === record.faction ? '#ffffff' : INK;
    ctx.fillText(text, tx, label);
  });
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = DIM;
};
