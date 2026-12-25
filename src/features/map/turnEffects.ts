import type { FactionId } from '../../types/game';
import type { UnitType } from '../../game/military';
import { factionColor } from '../../ui/factionVisuals';
import type { Fx } from './effects';
import { ring, sparks } from './fxKit';
import type { FxEnv } from './fxKit';
import { along, hexPath, smoothPath } from './geometry';
import type { ZoneGeo } from './geometry';
import { outlined } from './labels';
import type { Scene } from './scene';
import { drawSprite } from './sprites';
import { easeIn, easeInOut, easeOut, easeOutBack, hash, lerp, mix, rgba, span } from './util';
import type { Vec } from './util';

/** Effects that belong to the turn film: building, threats, dealings, routine work and income. */

const FONT = "system-ui, 'Segoe UI', Roboto, sans-serif";
type Shape = Omit<Fx, 'ms'>;

const UNIT_LABELS: Record<UnitType, string> = {
  surface_fleet: 'Surface fleet', submarine: 'Submarine', aircraft: 'Air wing', ground_forces: 'Ground forces',
  icebreaker_combat: 'Armed icebreaker', missile_battery: 'Missile battery',
};

/** Darkens a zone so that its usual units and icons do not compete with the effect. */
export const dim = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, alpha: number): void => {
  hexPath(ctx, geo.c, 0.96);
  ctx.fillStyle = `rgba(4,10,20,${alpha})`;
  ctx.fill();
};

const label = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, px: number): void => {
  const size = Math.max(16, 12 * px);
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + size * 1.2;
  ctx.fillStyle = 'rgba(4,10,20,0.92)';
  ctx.fillRect(x - w / 2, y - size * 0.8, w, size * 1.6);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y + size * 0.8 - 3, w, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y);
};

/** Ground units come down on cables, aircraft fly in and ships surface, each onto a ring in their colour. */
export const buildFx = (geo: ZoneGeo, faction: FactionId, unitType: UnitType): Shape => {
  const color = factionColor(faction);
  const c = { x: geo.c.x, y: geo.c.y - 6 };
  const water = c.y + 27;
  const air = unitType === 'aircraft';
  const ship = unitType === 'surface_fleet' || unitType === 'submarine' || unitType === 'icebreaker_combat';
  return {
    area: [geo.c],
    stillAt: 0.7,
    draw(ctx, t, env) {
      const fade = Math.min(span(t, 0, 0.08), 1 - span(t, 0.9, 1));
      const arrive = env.still ? 1 : span(t, 0.08, 0.48);
      const set = env.still ? 1 : span(t, 0.46, 0.62);
      ctx.globalAlpha = fade;
      dim(ctx, geo, 0.7);
      // The ring it lands in
      const wide = (env.still ? 1 : easeOutBack(span(t, 0, 0.24))) * 58;
      if (wide > 0) {
        ctx.beginPath();
        ctx.ellipse(c.x, water, wide, wide * 0.34, 0, 0, Math.PI * 2);
        ctx.fillStyle = rgba(color, 0.28);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(5, 2 * env.px);
        ctx.stroke();
        ctx.setLineDash([9, 8]);
        ctx.lineDashOffset = env.still ? 0 : env.ms / 34;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = Math.max(2, env.px);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      const size = 84;
      if (ship) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(c.x - 80, c.y - 90, 160, water + 2 - (c.y - 90));
        ctx.clip();
        drawSprite(ctx, unitType, color, c.x, lerp(c.y + 66, c.y + 2, easeOutBack(arrive)), size);
        ctx.restore();
        ctx.fillStyle = 'rgba(232,248,255,0.9)';
        for (let i = 0; i < 9; i++) {
          const x = c.x + (i - 4) * 11 + (hash(i, 5) - 0.5) * 6;
          const h = env.still ? 3 : 3 + Math.max(0, Math.sin(env.ms / 170 + i * 1.9)) * 9 * (1 - set * 0.7);
          ctx.fillRect(x - 5, water - h + 2, 10, h);
        }
      } else {
        const from = air ? { x: c.x - 150, y: c.y - 130 } : { x: c.x, y: c.y - 170 };
        const k = air ? easeOut(arrive) : arrive < 1 ? easeInOut(arrive) : 1;
        const x = lerp(from.x, c.x, k);
        const y = lerp(from.y, c.y, k);
        ctx.fillStyle = `rgba(3,9,18,${0.5 * k})`;
        ctx.fillRect(c.x - 34 * k, water - 5, 68 * k, 10);
        if (!air && set < 1) {
          ctx.strokeStyle = 'rgba(226,240,250,0.9)';
          ctx.lineWidth = 2.5;
          const slack = easeIn(set) * 150;
          ctx.beginPath();
          [-24, 24].forEach(dx => {
            ctx.moveTo(c.x + dx * 0.4, c.y - 210);
            ctx.lineTo(x + dx, Math.max(c.y - 210, y - 18 - slack));
          });
          ctx.stroke();
        }
        drawSprite(ctx, unitType, color, x, y, size);
      }
      if (!env.still && set > 0) {
        const u = span(t, 0.46, 0.8);
        ctx.globalAlpha = fade;
        ring(ctx, { x: c.x, y: water - 8 }, 40 + easeOut(u) * 62, color, (1 - u) * 0.9, 6 * (1 - u) + 1);
        sparks(ctx, { x: c.x, y: water }, u, geo.c.x | 0, 14, 70, ship ? ['#e8f8ff', '#9fd8ee'] : ['#d6e4ee', color], 26);
      }
      if (set > 0) {
        ctx.globalAlpha = fade * set;
        label(ctx, UNIT_LABELS[unitType], c.x, c.y + 62, color, env.px);
      }
      ctx.globalAlpha = 1;
    },
  };
};

const arrowHead = (ctx: CanvasRenderingContext2D, p: Vec & { angle: number }, size: number): void => {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.7, -size * 0.95);
  ctx.lineTo(-size * 0.25, 0);
  ctx.lineTo(-size * 0.7, size * 0.95);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fill();
  ctx.restore();
};

/** A heavy arrow pushes out of the rival's zone again and again and stops at the border. */
/** The map around a zone goes dark, and only the two zones it is about stay in the light. */
const spotlight = (ctx: CanvasRenderingContext2D, from: Vec, to: Vec, alpha: number): void => {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const reach = Math.hypot(from.x - to.x, from.y - to.y) / 2 + 100;
  const g = ctx.createRadialGradient(mid.x, mid.y, reach * 0.72, mid.x, mid.y, reach + 128);
  [0, alpha, 0].forEach((a, i) => g.addColorStop([0, 0.35, 1][i], `rgba(2,5,12,${a})`));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(mid.x, mid.y, reach + 128, 0, Math.PI * 2);
  ctx.fill();
};

/** `mine`: it is the player who is threatened, so the map tells it with more weight in the same time. */
export const threatFx = (geo: ZoneGeo, from: ZoneGeo | undefined, faction: FactionId, mine: boolean): Shape => {
  const color = factionColor(faction);
  const c = geo.c;
  const start = from?.c ?? { x: c.x, y: c.y - 190 };
  const tip = { x: lerp(start.x, c.x, 0.72), y: lerp(start.y, c.y, 0.72) };
  const angle = Math.atan2(c.y - start.y, c.x - start.x);
  return {
    area: [start, c],
    stillAt: 0.5,
    draw(ctx, t, env) {
      const fade = Math.min(span(t, 0, 0.1), 1 - span(t, 0.9, 1));
      // Slow pulses, about one a second whatever the film speed.
      const beat = env.still ? 0.8 : (env.ms / 950) % 1;
      if (mine) {
        spotlight(ctx, start, c, 0.58 * fade);
        // The blow that is only announced: it lands once, when the arrow first arrives.
        const u = span(t, 0.2, 0.62);
        if (u > 0) {
          ring(ctx, c, 40 + easeOut(u) * 150, '#ff6b61', 1 - u, 9 * (1 - u) + 2);
          env.shake(Math.max(0, 3.5 - u * 8));
        }
      }
      ctx.globalAlpha = fade;
      hexPath(ctx, c, 0.93);
      ctx.fillStyle = rgba('#ff3b30', 0.1 + 0.12 * Math.sin(beat * Math.PI));
      ctx.fill();
      ctx.strokeStyle = '#ff6b61';
      ctx.lineWidth = Math.max(6, 3 * env.px);
      ctx.stroke();
      const reach = env.still ? 1 : easeOut(Math.min(1, beat * 1.7));
      const head = { x: lerp(start.x, tip.x, reach), y: lerp(start.y, tip.y, reach), angle };
      ctx.globalAlpha = fade * (env.still ? 1 : 1 - span(beat, 0.8, 1) * 0.6);
      const shaft = (width: number, style: string): void => {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(head.x - Math.cos(angle) * 10, head.y - Math.sin(angle) * 10);
        ctx.stroke();
      };
      shaft(34, 'rgba(4,10,20,0.9)');
      ctx.strokeStyle = 'rgba(4,10,20,0.9)';
      ctx.lineWidth = 11;
      ctx.fillStyle = color;
      arrowHead(ctx, head, 40);
      shaft(23, color);
      ctx.globalAlpha = fade;
      drawSprite(ctx, 'strike', undefined, start.x, start.y, 58);
      drawSprite(ctx, 'warning', undefined, c.x + Math.cos(angle) * 34, c.y + Math.sin(angle) * 34 - 4, 44);
      ctx.globalAlpha = 1;
    },
  };
};

/** A line between two powers with signals running along it: green for a deal, red for pressure. */
export const linkFx = (scene: Scene, from: ZoneGeo, to: ZoneGeo, faction: FactionId, friendly: boolean): Shape => {
  const a = from.c;
  const b = to.c;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const lift = Math.min(90, len * 0.28);
  const mid = { x: (a.x + b.x) / 2 + ((b.y - a.y) / len) * lift, y: (a.y + b.y) / 2 - ((b.x - a.x) / len) * lift };
  const path = smoothPath([a, mid, b], 18);
  const tone = friendly ? '#5bd68a' : '#ff6b61';
  const ends = [{ c: a, color: factionColor(faction) }, { c: b, color: factionColor(scene.ownerOf(to.id)) }];
  return {
    area: path,
    stillAt: 0.6,
    draw(ctx, t, env) {
      const fade = Math.min(span(t, 0, 0.08), 1 - span(t, 0.88, 1));
      const u = env.still ? 1 : easeInOut(span(t, 0.05, 0.4));
      const n = Math.max(2, Math.ceil(path.length * u));
      const line = (width: number, style: string): void => {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        path.slice(0, n).forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      };
      ctx.globalAlpha = fade;
      line(Math.max(12, 6 * env.px), 'rgba(4,10,20,0.8)');
      if (!friendly) ctx.setLineDash([16, 10]);
      line(Math.max(6, 3 * env.px), tone);
      ctx.setLineDash([]);
      ends.forEach(({ c, color }, i) => {
        if (i === 1 && u < 1) return;
        ctx.beginPath();
        ctx.arc(c.x, c.y, 22, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4,10,20,0.9)';
        ctx.fill();
        ring(ctx, c, 22, color, 1, 6);
        if (!env.still && i === 1) {
          const v = span(t, 0.4, 0.8);
          ring(ctx, c, 22 + easeOut(v) * 70, tone, 1 - v, 5);
        }
      });
      if (u >= 1) {
        for (let i = 0; i < 3; i++) {
          const p = along(path, env.still ? (i + 1) / 4 : (env.ms / 900 + i / 3) % 1);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(p.x - 5, p.y - 5, 10, 10);
        }
        // A tick or a cross says the same without the colour.
        const s = easeOutBack(env.still ? 1 : span(t, 0.4, 0.55));
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.scale(s, s);
        ctx.strokeStyle = tone;
        ctx.lineWidth = 7;
        ctx.beginPath();
        if (friendly) {
          ctx.moveTo(-10, 0);
          ctx.lineTo(-2, 8);
          ctx.lineTo(11, -8);
        } else {
          ctx.moveTo(-8, -8);
          ctx.lineTo(8, 8);
          ctx.moveTo(8, -8);
          ctx.lineTo(-8, 8);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    },
  };
};

/** Routine work: a quiet double ring in the faction's colour. */
export const workFx = (geo: ZoneGeo, faction: FactionId): Shape => {
  const color = factionColor(faction);
  return {
    area: [geo.c],
    stillAt: 0.4,
    draw(ctx, t, env) {
      const fade = 1 - span(t, 0.75, 1);
      [0, 0.25].forEach(o => {
        const u = env.still ? 0.5 + o : span(t, o, o + 0.65);
        if (u <= 0) return;
        hexPath(ctx, geo.c, 0.35 + easeOut(u) * 0.62);
        ctx.strokeStyle = rgba(mix(color, '#ffffff', 0.25), (env.still ? 0.9 : 1 - u * 0.5) * fade);
        ctx.lineWidth = Math.max(4, 2 * env.px);
        ctx.stroke();
      });
    },
  };
};

/** Something worth a look: a gold marker bobs over the zone. */
export const chanceFx = (geo: ZoneGeo): Shape => ({
  area: [geo.c],
  stillAt: 0.5,
  draw(ctx, t, env) {
    const c = geo.c;
    const fade = Math.min(span(t, 0, 0.12), 1 - span(t, 0.86, 1));
    const bob = env.still ? 0 : Math.sin(env.ms / 260) * 5;
    ctx.globalAlpha = fade;
    hexPath(ctx, c, 0.94);
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = Math.max(5, 2.4 * env.px);
    ctx.stroke();
    ctx.save();
    ctx.translate(c.x, c.y - 14 + bob);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(4,10,20,0.92)';
    ctx.fillRect(-29, -29, 58, 58);
    ctx.fillStyle = '#ffd24a';
    ctx.fillRect(-21, -21, 42, 42);
    ctx.restore();
    ctx.fillStyle = '#0b1624';
    ctx.fillRect(c.x - 4, c.y - 30 + bob, 8, 20);
    ctx.fillRect(c.x - 4, c.y - 5 + bob, 8, 7);
    ctx.globalAlpha = 1;
  },
});

const coin = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void => {
  ctx.fillStyle = '#07111f';
  ctx.fillRect(x - s - 2, y - s - 2, s * 2 + 4, s * 2 + 4);
  ctx.fillStyle = '#ffd24a';
  ctx.fillRect(x - s, y - s, s * 2, s * 2);
  ctx.fillStyle = '#fff3c4';
  ctx.fillRect(x - s * 0.4, y - s * 0.6, s * 0.7, s * 1.2);
};

/** Coins rise from every zone the player holds; the sum stands over the middle one. */
export const incomeFx = (zones: ZoneGeo[], text: string, faction: FactionId): Shape => {
  const n = zones.length;
  const mean = { x: zones.reduce((s, z) => s + z.c.x, 0) / n, y: zones.reduce((s, z) => s + z.c.y, 0) / n };
  const away = (z: ZoneGeo): number => Math.hypot(z.c.x - mean.x, z.c.y - mean.y);
  const middle = [...zones].sort((a, b) => away(a) - away(b))[0].c;
  const color = factionColor(faction);
  return {
    area: zones.map(z => z.c),
    stillAt: 0.5,
    draw(ctx, t, env: FxEnv) {
      const fade = 1 - span(t, 0.84, 1);
      zones.forEach((z, k) => {
        const own = env.still ? 0.4 : span(t, k * 0.02, 0.62 + k * 0.02);
        hexPath(ctx, z.c, 0.95);
        ctx.fillStyle = rgba(color, 0.22 * Math.sin(Math.min(1, own) * Math.PI));
        ctx.fill();
        for (let i = 0; i < 4; i++) {
          const u = env.still ? 0.35 : span(own, i * 0.1, 0.7 + i * 0.1);
          if (u <= 0 || u >= 1) continue;
          ctx.globalAlpha = Math.min(1, (1 - u) * 2.5);
          coin(ctx, z.c.x + (i - 1.5) * 26, z.c.y + 34 - easeOut(u) * 84 - hash(k, i) * 14, 6);
        }
        ctx.globalAlpha = 1;
      });
      const size = Math.max(30, 21 * env.px) * (env.still ? 1 : Math.max(0.2, easeOutBack(span(t, 0.12, 0.3))));
      if (t < 0.12 && !env.still) return;
      ctx.globalAlpha = fade;
      ctx.font = `800 ${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tone = text.startsWith('-') ? '#ff8178' : '#7ff0a8';
      text.split(', ').forEach((line, i, all) => {
        outlined(ctx, line, middle.x, middle.y - 8 + (i - (all.length - 1) / 2) * size * 1.1 - (env.still ? 0 : easeOut(t) * 24), tone, size * 0.26);
      });
      ctx.globalAlpha = 1;
    },
  };
};
