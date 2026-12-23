import type { EventData } from '../../game/events';
import type { OperationType, UnitType } from '../../game/military';
import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import type { Fx } from './effects';
import { ring, sparks } from './fxKit';
import { along, hexPath, smoothPath } from './geometry';
import type { ZoneGeo } from './geometry';
import { PRIZE_COLOR, drawSite } from './objectiveDraw';
import { drawSprite } from './sprites';
import { dim } from './turnEffects';
import { TAU, clamp, easeInOut, easeOut, easeOutBack, hash, lerp, mix, rgba, span } from './util';
import type { Vec } from './util';

/** Effects of the long game, and forces setting out for a battle. */

type Shape = Omit<Fx, 'ms'>;

/** Light turning slowly behind something worth looking at. */
const rays = (ctx: CanvasRenderingContext2D, c: Vec, reach: number, color: string, alpha: number, turn: number): void => {
  ctx.fillStyle = rgba(color, alpha);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + turn;
    const r = reach * (i % 2 ? 0.72 : 1);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(c.x + Math.cos(a - 0.13) * r, c.y + Math.sin(a - 0.13) * r);
    ctx.lineTo(c.x + Math.cos(a + 0.13) * r, c.y + Math.sin(a + 0.13) * r);
    ctx.fill();
  }
};

/** A floor goes up. The last one is a moment: light, fireworks and a ring over the neighbouring zones. */
export const projectFx = (
  geo: ZoneGeo, faction: FactionId, paid: number, stages: number, status: EventData['project']['status'],
): Shape => {
  const color = factionColor(faction);
  const { c } = geo;
  const done = status === 'finished';
  const lost = status === 'lost';
  return {
    area: [c],
    stillAt: 0.7,
    draw(ctx, t, env) {
      const inn = span(t, 0, 0.12);
      const fade = Math.min(inn, 1 - span(t, 0.9, 1));
      const rise = env.still ? 1 : easeOut(span(t, 0.14, done ? 0.4 : 0.5));
      ctx.globalAlpha = fade;
      dim(ctx, geo, 0.78);
      if (done && rise >= 1) {
        ctx.save();
        hexPath(ctx, c, 0.97);
        ctx.clip();
        rays(ctx, { x: c.x, y: c.y - 6 }, 130 * easeOut(env.still ? 1 : span(t, 0.4, 0.6)), PRIZE_COLOR, 0.3, env.still ? 0 : env.ms / 2400);
        ctx.restore();
      }
      const floors = lost ? lerp(paid, 0, rise) : Math.max(0, paid - 1) + rise;
      const land = done && !env.still ? 1 + Math.sin(span(t, 0.4, 0.55) * Math.PI) * 0.12 : 1;
      drawSite(ctx, c.x, c.y + 56, 112 * land, lost ? mix(color, '#2a323c', 0.6) : color, floors, stages, done && rise >= 1);
      if (!env.still && rise < 1) {
        // Sparks of the welders while it goes up
        const height = c.y + 42 - (92 * floors) / Math.max(1, stages);
        for (let i = 0; i < 7; i++) {
          const u = (env.ms / 420 + hash(i, 61)) % 1;
          ctx.fillStyle = i % 2 ? '#fff6d0' : PRIZE_COLOR;
          ctx.globalAlpha = fade * (1 - u);
          ctx.fillRect(c.x + (hash(i, 62) - 0.5) * 60 + (hash(i, 63) - 0.5) * 30 * u, height + u * u * 34, 5, 5);
        }
        ctx.globalAlpha = fade;
      }
      if (!env.still && done) {
        const u = span(t, 0.4, 0.75);
        ring(ctx, c, 40 + easeOut(u) * 170, PRIZE_COLOR, 1 - u, 10 * (1 - u) + 2);
        [0, 1, 2].forEach(k => {
          const at = { x: c.x + (k - 1) * 58, y: c.y - 46 - (k % 2) * 26 };
          sparks(ctx, at, span(t, 0.42 + k * 0.11, 0.72 + k * 0.11), k * 31 + 5, 18, 66, [PRIZE_COLOR, color, '#ffffff'], 26);
        });
      }
      ctx.globalAlpha = 1;
    },
  };
};

/** A prize goes up, changes hands or is won. */
export const flashpointFx = (geo: ZoneGeo, faction: FactionId | null, status: EventData['flashpoint']['status']): Shape => {
  const color = faction ? factionColor(faction) : PRIZE_COLOR;
  const { c } = geo;
  const won = status === 'settled';
  return {
    area: [c],
    stillAt: 0.6,
    draw(ctx, t, env) {
      const fade = Math.min(span(t, 0, 0.1), 1 - span(t, 0.88, 1));
      const pop = env.still ? 1 : Math.max(0.1, easeOutBack(span(t, 0.05, 0.28)));
      ctx.globalAlpha = fade;
      dim(ctx, geo, 0.66);
      hexPath(ctx, c, 0.94);
      ctx.fillStyle = rgba(color, won ? 0.34 : 0.16);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(8, 3.4 * env.px);
      ctx.stroke();
      ctx.save();
      hexPath(ctx, c, 0.94);
      ctx.clip();
      rays(ctx, c, 120 * pop, won || !faction ? PRIZE_COLOR : color, won ? 0.34 : 0.2, env.still ? 0 : env.ms / 2600);
      ctx.restore();
      if (!env.still) {
        const u = span(t, 0.14, 0.55);
        ring(ctx, c, 30 + easeOut(u) * 110, color, 1 - u, 8 * (1 - u) + 1);
        if (won) sparks(ctx, c, span(t, 0.22, 0.75), 91, 26, 120, [PRIZE_COLOR, color, '#ffffff'], 40);
      }
      drawSprite(ctx, 'cup', undefined, c.x, c.y - (faction ? 12 : 0), 78 * pop);
      if (faction) drawSprite(ctx, 'flag', color, c.x + 34, c.y + 30, 44 * pop);
      ctx.globalAlpha = 1;
    },
  };
};

interface Column {
  path: Vec[];
  units: UnitType[];
}

/** How far along its way a force has come when the shooting starts. A strike flies over the zone, others stop at its border. */
const STOP_AT: Partial<Record<OperationType, number>> = { strike: 1 };

/** Forces leave their zones, close in and open fire. The picture ends there: how it goes on is the scene's to tell. */
export const musterFx = (
  geo: ZoneGeo, faction: FactionId, defender: FactionId, operation: OperationType, routes: Column[],
): Shape => {
  const color = factionColor(faction);
  const foe = factionColor(defender);
  const { c } = geo;
  const columns = routes.map(({ path, units }) => {
    const pts = path.length > 1 ? path : [{ x: c.x - 70, y: c.y + 16 }, { x: c.x - 30, y: c.y + 8 }];
    const line = smoothPath(pts);
    const length = pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - pts[i].x, p.y - pts[i].y), 0);
    // Stops 74 units short of the middle: just inside the border.
    return { line, units: units.slice(0, 4), stop: STOP_AT[operation] ?? (path.length > 1 ? clamp(1 - 74 / Math.max(1, length), 0.3, 1) : 1) };
  });
  return {
    area: columns.length > 0 ? columns.flatMap(k => k.line) : [c],
    stillAt: 0.6,
    draw(ctx, t, env) {
      const inn = span(t, 0, 0.06);
      const go = env.still ? 1 : easeInOut(span(t, 0.04, 0.68));
      const fire = env.still ? 0 : span(t, 0.62, 1);
      const beat = env.still ? 0.5 : 0.5 + 0.5 * Math.sin(env.ms / 230);
      ctx.globalAlpha = inn;
      hexPath(ctx, c, 0.95);
      ctx.fillStyle = `rgba(255,90,72,${0.1 + beat * 0.1})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(3,9,18,0.85)';
      ctx.lineWidth = Math.max(12, 6 * env.px);
      ctx.stroke();
      ctx.strokeStyle = '#ff6b5e';
      ctx.lineWidth = Math.max(6, 3 * env.px);
      ctx.stroke();
      if (operation === 'blockade') {
        // The ring closes round the zone.
        ctx.setLineDash([20, 12]);
        ctx.lineDashOffset = env.still ? 0 : -env.ms / 24;
        hexPath(ctx, c, lerp(1.7, 1.12, go));
        ctx.strokeStyle = rgba(color, 0.9);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      columns.forEach(({ line, units, stop }, k) => {
        const u = go * stop;
        const head = along(line, u);
        ctx.globalAlpha = inn * 0.75;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(6, 2.6 * env.px);
        ctx.setLineDash([12, 9]);
        ctx.beginPath();
        line.slice(0, Math.max(2, Math.ceil(line.length * stop))).forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
        ctx.setLineDash([]);
        units.forEach((type, i) => {
          const p = along(line, Math.max(0, u - i * 0.02));
          // Fan out across the way they are going.
          const side = (i - (units.length - 1) / 2) * 40;
          const x = p.x - Math.sin(p.angle) * side;
          const y = p.y + Math.cos(p.angle) * side;
          const air = type === 'aircraft';
          if (!env.still && go > 0 && go < 1) {
            ctx.fillStyle = air ? '#eef9ff' : type === 'ground_forces' ? '#0b1624' : '#d9f3fb';
            for (let w = 1; w <= 7; w++) {
              const s = 7 - w * 0.6;
              ctx.globalAlpha = inn * (0.7 - w * 0.08);
              ctx.fillRect(x - Math.cos(p.angle) * (24 + w * 9) - s / 2, y - Math.sin(p.angle) * (24 + w * 9) + 9 - s / 2, s, s);
            }
          }
          ctx.globalAlpha = inn * 0.4;
          ctx.fillStyle = '#030912';
          ctx.fillRect(x - 22, y + (air ? 24 : 15), 44, 6);
          ctx.globalAlpha = inn;
          const bob = env.still ? 0 : Math.sin(env.ms / 150 + i) * 2;
          drawSprite(ctx, type, color, x, y - (air ? 14 : 2) + bob, 58, Math.cos(p.angle) < -0.05);
        });
        if (fire <= 0) return;
        // First shots, in both directions: nobody is ahead yet.
        for (let i = 0; i < 12; i++) {
          const out = i % 2 === 0;
          const f = (env.ms / 330 + hash(i, k + 71)) % 1.5;
          if (f >= 1) continue;
          const a = { x: head.x + (hash(i, 72) - 0.5) * 50, y: head.y + (hash(i, 73) - 0.5) * 50 };
          const b = { x: c.x + (hash(i, 74) - 0.5) * 90, y: c.y + (hash(i, 75) - 0.5) * 70 };
          const at = (q: number): Vec => ({ x: lerp(out ? a.x : b.x, out ? b.x : a.x, q), y: lerp(out ? a.y : b.y, out ? b.y : a.y, q) - Math.sin(q * Math.PI) * 16 });
          const p = at(f);
          const q = at(Math.max(0, f - 0.2));
          ctx.globalAlpha = Math.min(1, fire * 4);
          ctx.strokeStyle = mix(out ? color : foe, '#fff2c0', 0.55);
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(q.x, q.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        [0, 0.22, 0.45, 0.66].forEach((from, i) => {
          const at = i % 2 ? { x: head.x + (i - 2) * 16, y: head.y - 10 } : { x: c.x + (i - 1) * 24, y: c.y + (i - 1) * 14 };
          sparks(ctx, at, span(fire, from, from + 0.42), i * 17 + k, 14, 56, ['#ffd24a', '#ff8a3c', '#fff6d0'], 22);
        });
        if (fire < 0.9) env.shake(2.5 * Math.min(1, fire * 3));
      });
      ctx.globalAlpha = 1;
    },
  };
};
