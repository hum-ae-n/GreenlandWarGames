import type { Fx } from './effects';
import { along, hexPath } from './geometry';
import type { ZoneGeo } from './geometry';
import { lanePath, shardsOf, tracePath } from './iceLook';
import type { Scene } from './scene';
import { drawSprite } from './sprites';
import { clamp, easeIn, easeInOut, easeOut, hash, lerp, span, TAU } from './util';
import { ring } from './fxKit';

/** The ice in the film: zones that freeze and thaw with the season, and a sea route that opens for good. */

const TONES = ['#eaf8ff', '#c4e3f0', '#a4cde0'];

const shard = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, turn: number, tone: string): void => {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.beginPath();
  ctx.moveTo(-size * 0.6, -size * 0.35);
  ctx.lineTo(size * 0.15, -size * 0.6);
  ctx.lineTo(size * 0.65, -size * 0.05);
  ctx.lineTo(size * 0.2, size * 0.55);
  ctx.lineTo(-size * 0.55, size * 0.4);
  ctx.closePath();
  ctx.fillStyle = tone;
  ctx.fill();
  ctx.strokeStyle = 'rgba(32,86,116,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
};

/** Crooked lines from the middle of the zone outwards. `u` is how far they have run. */
const cracks = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, u: number): void => {
  const seed = Math.round(geo.c.x + geo.c.y * 5);
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    let { x, y } = geo.c;
    let a = ((k + hash(seed, k)) / 6) * TAU;
    ctx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      const part = clamp(u * 6 - s, 0, 1);
      if (part <= 0) break;
      a += (hash(seed + s, k + 9) - 0.5) * 1.1;
      x += Math.cos(a) * 15 * part;
      y += Math.sin(a) * 15 * part;
      ctx.lineTo(x, y);
    }
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(8,44,70,0.95)';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,232,255,0.95)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
};

/**
 * The new season reaches the zones: ice breaks up over those in `thaws` and closes over those in `freezes`, from the
 * outside in or from the pole out. Until the flip the map shows the ice of the old season.
 */
export const frostFx = (scene: Scene, freezes: ZoneGeo[], thaws: ZoneGeo[]): Omit<Fx, 'ms'> => {
  const far = 560;
  const late = (geo: ZoneGeo, inwards: boolean): number => {
    const d = clamp(Math.hypot(geo.c.x, geo.c.y) / far, 0, 1);
    return (inwards ? 1 - d : d) * 0.22;
  };
  return {
    area: [...freezes, ...thaws].map(g => g.c), stillAt: 0.75, flipAt: 0.5,
    flip: () => { scene.iceFrom = null; },
    draw(ctx, t, env) {
      if (env.still) {
        [...freezes, ...thaws].forEach(geo => {
          hexPath(ctx, geo.c, 0.93);
          ctx.strokeStyle = freezes.includes(geo) ? 'rgba(255,255,255,0.95)' : 'rgba(92,214,255,0.95)';
          ctx.lineWidth = Math.max(6, 3 * env.px);
          ctx.stroke();
        });
        return;
      }
      thaws.forEach(geo => {
        const d = late(geo, false);
        const split = span(t, d, 0.5);
        if (t < 0.5) {
          cracks(ctx, geo, easeOut(split));
          return;
        }
        // The plates let go, turn and sink.
        const u = span(t, 0.5, 0.78 + d);
        if (u >= 1) return;
        ctx.globalAlpha = 1 - easeIn(u);
        shardsOf(geo).forEach((s, i) => {
          const r = s.r + easeOut(u) * 34;
          shard(ctx, geo.c.x + Math.cos(s.a) * r, geo.c.y + Math.sin(s.a) * r * 0.9 + u * 6, s.size * (1 - u * 0.45), s.a + u * (i % 2 ? 0.9 : -0.9), TONES[s.tone]);
        });
        ctx.globalAlpha = 1;
        ring(ctx, geo.c, 30 + easeOut(u) * 62, '#5cd6ff', (1 - u) * 0.75, 5 * (1 - u) + 1);
      });
      freezes.forEach(geo => {
        const d = late(geo, false);
        const u = span(t, d, 0.5);
        if (t < 0.5) {
          ctx.globalAlpha = Math.min(1, u * 1.6);
          shardsOf(geo).forEach((s, i) => {
            const r = lerp(104, s.r, easeInOut(u));
            shard(ctx, geo.c.x + Math.cos(s.a) * r, geo.c.y + Math.sin(s.a) * r * 0.9, s.size * (0.6 + u * 0.55), s.a + (1 - u) * (i % 2 ? 1.2 : -1.2), TONES[s.tone]);
          });
          ctx.globalAlpha = 1;
          return;
        }
        // A cold glint runs across the closed lid.
        const g = span(t, 0.5 + d * 0.6, 0.86 + d * 0.6);
        if (g <= 0 || g >= 1) return;
        ctx.save();
        hexPath(ctx, geo.c, 0.93);
        ctx.clip();
        const x = geo.c.x + lerp(-150, 150, easeInOut(g));
        const shine = ctx.createLinearGradient(x - 34, 0, x + 34, 0);
        shine.addColorStop(0, 'rgba(255,255,255,0)');
        shine.addColorStop(0.5, 'rgba(255,255,255,0.7)');
        shine.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = shine;
        ctx.transform(1, 0, -0.35, 1, geo.c.y * 0.35, 0);
        ctx.fillRect(x - 40, geo.c.y - 100, 80, 200);
        ctx.restore();
      });
    },
  };
};

/** A line of light runs along the route, the ice beside it breaks away, and the first convoy follows. */
export const routeFx = (scene: Scene, routeId: string): Omit<Fx, 'ms'> | null => {
  const path = lanePath(routeId);
  if (path.length === 0) return null;
  const area = path.filter((_, i) => i % 10 === 0 || i === path.length - 1);
  return {
    area, stillAt: 0.9, flipAt: 0.6,
    flip: () => { scene.unopened.delete(routeId); },
    draw(ctx, t, env) {
      const head = env.still ? 1 : easeInOut(span(t, 0.02, 0.62));
      const fade = env.still ? 1 : 1 - span(t, 0.9, 1);
      const count = Math.max(2, Math.ceil(head * (path.length - 1)) + 1);
      const lit = path.slice(0, count);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.globalAlpha = fade;
      const wide = Math.max(1, env.px / 1.4);
      ([[30, 'rgba(70,222,236,0.2)'], [17, 'rgba(112,238,240,0.36)'], [8, 'rgba(178,255,246,0.92)'], [3, '#ffffff']] as const)
        .forEach(([w, color]) => {
          tracePath(ctx, lit);
          ctx.strokeStyle = color;
          ctx.lineWidth = w * wide;
          ctx.stroke();
        });
      if (!env.still) {
        const tip = along(path, head);
        // Brash ice thrown aside where the light has just been.
        for (let i = 0; i < 46; i++) {
          const at = hash(i, 61);
          const age = (head - at) * 5;
          if (age <= 0 || age >= 1) continue;
          const p = along(path, at);
          const side = i % 2 ? 1 : -1;
          const d = 12 + easeOut(age) * (26 + hash(i, 62) * 34);
          ctx.globalAlpha = fade * (1 - age);
          shard(ctx, p.x - Math.sin(p.angle) * d * side, p.y + Math.cos(p.angle) * d * side, 8 + hash(i, 63) * 10, i + age * 2 * side, TONES[i % 3]);
        }
        ctx.globalAlpha = fade * (1 - span(t, 0.62, 0.74));
        const glow = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 62 * wide);
        glow.addColorStop(0, 'rgba(255,255,255,0.95)');
        glow.addColorStop(0.3, 'rgba(150,250,246,0.6)');
        glow.addColorStop(1, 'rgba(90,220,240,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(tip.x - 62 * wide, tip.y - 62 * wide, 124 * wide, 124 * wide);
      }
      // The convoy. In a still picture it is already on its way.
      for (let k = 0; k < 4; k++) {
        const u = env.still ? 0.2 + k * 0.2 : easeOut(span(t, 0.2, 1)) * 0.86 - k * 0.085;
        if (u <= 0.01) continue;
        const p = along(path, u);
        const bob = env.still ? 0 : Math.sin(env.ms / 170 + k * 1.4) * 1.6;
        ctx.globalAlpha = fade * clamp(u * 14, 0, 1);
        ctx.fillStyle = 'rgba(240,252,255,0.75)';
        for (let w = 1; w <= 4 && !env.still; w++) {
          const q = along(path, Math.max(0, u - 0.008 - w * 0.008));
          ctx.fillRect(q.x - 3, q.y + 3, 6 - w, 4);
        }
        drawSprite(ctx, 'cargo', undefined, p.x, p.y - 3 + bob, 42 * Math.min(1.5, wide), Math.cos(p.angle) < 0);
      }
      ctx.globalAlpha = 1;
      ctx.lineCap = 'butt';
    },
  };
};
