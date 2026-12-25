import type { FactionId } from '../../types/game';
import { factionColor } from '../../ui/factionVisuals';
import type { Fx } from './effects';
import { along, CORNERS, hexPath } from './geometry';
import type { ZoneGeo } from './geometry';
import { easeInOut, mix, rgba, span } from './util';
import type { Vec } from './util';

/** A great power says in public what it wants, or is about to get it. */

/** The outer borders of a realm as closed lines, one for each part that hangs together, and one for each hole. */
export const realmBorders = (zones: ZoneGeo[]): Vec[][] => {
  const inside = new Set(zones.map(z => z.id));
  const id = (p: Vec): string => `${Math.round(p.x)},${Math.round(p.y)}`;
  const from = new Map<string, { a: Vec; b: Vec }[]>();
  zones.forEach(geo => geo.across.forEach((n, i) => {
    if (n !== null && inside.has(n)) return;
    const at = (k: Vec): Vec => ({ x: geo.c.x + k.x, y: geo.c.y + k.y });
    const side = { a: at(CORNERS[i]), b: at(CORNERS[(i + 1) % 6]) };
    from.set(id(side.a), [...(from.get(id(side.a)) ?? []), side]);
  }));
  const loops: Vec[][] = [];
  // Every corner has as many sides coming in as going out, so each walk ends where it began.
  for (const sides of from.values()) {
    while (sides.length > 0) {
      const first = sides.pop()!;
      const line = [first.a, first.b];
      for (let next = from.get(id(first.b))?.pop(); next; next = from.get(id(next.b))?.pop()) line.push(next.b);
      loops.push(line);
    }
  }
  return loops.sort((a, b) => b.length - a.length);
};

/** Evenly spaced points, so that a light runs at an even speed. */
const fine = (line: Vec[]): Vec[] =>
  line.flatMap((p, i) => (i === line.length - 1 ? [p] : Array.from({ length: 6 }, (_, k) => ({
    x: p.x + ((line[i + 1].x - p.x) * k) / 6, y: p.y + ((line[i + 1].y - p.y) * k) / 6,
  }))));

/**
 * 'ambition': the border lights up once around the whole realm.
 * 'countdown': the lights go out everywhere else. The full-screen card follows.
 */
export const realmFx = (faction: FactionId, zones: ZoneGeo[], mood: 'ambition' | 'countdown'): Omit<Fx, 'ms'> => {
  const color = mix(factionColor(faction), '#ffffff', 0.3);
  const loops = realmBorders(zones).map(fine);
  const last = mood === 'countdown';
  const line = (ctx: CanvasRenderingContext2D, pts: Vec[], width: number, style: string): void => {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  return {
    area: zones.map(z => z.c), wide: last, stillAt: 0.7,
    draw(ctx, t, env) {
      const inn = env.still ? 1 : span(t, 0, 0.16);
      const fade = env.still ? 1 : 1 - span(t, last ? 0.92 : 0.84, 1);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (last) {
        // Night falls over everybody else.
        ctx.save();
        const { w, h } = env.screen();
        ctx.fillStyle = `rgba(2,6,14,${0.8 * inn * fade})`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
        ctx.globalCompositeOperation = 'destination-out';
        zones.forEach(geo => {
          hexPath(ctx, geo.c, 1);
          ctx.fill();
        });
        ctx.globalCompositeOperation = 'source-over';
        // One slow breath of light, from the first zone to the last.
        zones.forEach((geo, i) => {
          const from = 0.14 + (i / Math.max(1, zones.length)) * 0.34;
          const glow = env.still ? 0.5 : Math.sin(span(t, from, from + 0.4) * Math.PI);
          hexPath(ctx, geo.c, 1);
          ctx.fillStyle = rgba(color, 0.42 * glow * fade);
          ctx.fill();
        });
        loops.forEach(l => {
          line(ctx, l, Math.max(18, 9 * env.px), rgba(color, 0.4 * inn * fade));
          line(ctx, l, Math.max(7, 3.6 * env.px), `rgba(255,255,255,${0.95 * inn * fade})`);
        });
      } else {
        const head = env.still ? 1 : easeInOut(span(t, 0.04, 0.78));
        zones.forEach(geo => {
          hexPath(ctx, geo.c, 1);
          ctx.fillStyle = rgba(color, 0.24 * head * fade);
          ctx.fill();
        });
        loops.forEach(l => {
          const lit = l.slice(0, Math.max(2, Math.ceil(head * (l.length - 1)) + 1));
          line(ctx, lit, Math.max(22, 11 * env.px), rgba(color, 0.34 * fade));
          line(ctx, lit, Math.max(10, 5 * env.px), rgba(color, 0.95 * fade));
          line(ctx, lit, Math.max(4, 2 * env.px), rgba('#ffffff', 0.95 * fade));
          if (env.still || head >= 1) return;
          const tip = along(l, head);
          const reach = Math.max(46, 24 * env.px);
          const glow = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, reach);
          glow.addColorStop(0, 'rgba(255,255,255,0.95)');
          glow.addColorStop(0.35, rgba(color, 0.6));
          glow.addColorStop(1, rgba(color, 0));
          ctx.fillStyle = glow;
          ctx.fillRect(tip.x - reach, tip.y - reach, reach * 2, reach * 2);
        });
      }
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'miter';
    },
  };
};
