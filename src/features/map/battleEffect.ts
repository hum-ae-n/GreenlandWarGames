import type { FactionId } from '../../types/game';
import type { UnitType } from '../../game/military';
import { factionColor } from '../../ui/factionVisuals';
import { ring, sparks } from './fxKit';
import type { FxEnv } from './fxKit';
import { hexPath } from './geometry';
import { outlined } from './labels';
import { drawSprite } from './sprites';
import { easeOut, easeOutBack, hash, lerp, mix, rgba, span } from './util';
import type { Vec } from './util';

export const battleMs = 2700;

interface BattleScene {
  c: Vec;
  from: Vec | null;
  wet: boolean;
  attacker: FactionId;
  defender: FactionId;
  success: boolean;
  attackerUnits?: UnitType[];
  defenderUnits?: UnitType[];
}

interface Fighter extends Vec {
  type: UnitType;
}

/** Big hits: when they land, and which side they strike (1 = defender). */
const HITS: { t: number; side: 0 | 1 }[] = [
  { t: 0.24, side: 1 }, { t: 0.4, side: 0 }, { t: 0.55, side: 1 }, { t: 0.69, side: 1 },
];

const lineUp = (types: UnitType[] | undefined, spare: UnitType[], x: number, y: number, face: number): Fighter[] => {
  const list = (types && types.length > 0 ? types : spare).slice(0, 3);
  return list.map((type, i) => ({
    type,
    x: x - face * (i === 1 && list.length > 1 ? 16 : 0),
    y: y + (i - (list.length - 1) / 2) * 38,
  }));
};

const smoke = (ctx: CanvasRenderingContext2D, x: number, y: number, t: number, seed: number): void => {
  if (t <= 0 || t >= 1) return;
  for (let i = 0; i < 9; i++) {
    const s = 9 + hash(seed, i) * 13 + t * 15;
    const px = x + (hash(seed + 1, i) - 0.5) * 36 * (0.5 + t);
    const py = y + (hash(seed + 2, i) - 0.5) * 24 - t * (24 + hash(seed + 3, i) * 34);
    ctx.globalAlpha = (1 - t) * 0.62;
    ctx.fillStyle = ['#26313d', '#43505d', '#75828e'][i % 3];
    ctx.fillRect(Math.round(px - s / 2), Math.round(py - s / 2), s, s);
  }
  ctx.globalAlpha = 1;
};

const blast = (ctx: CanvasRenderingContext2D, x: number, y: number, t: number, seed: number, bright: boolean): void => {
  if (t <= 0 || t >= 1) return;
  const r = 12 + easeOut(t) * 30;
  const cols = bright ? ['#fff6d0', '#ffd24a', '#ff8a3c', '#d8432e'] : ['#ffb35c', '#ff8a3c', '#d8432e', '#8c2f28'];
  // A chunky pixel fireball: blocks on a rough disc, hot in the middle.
  const cell = 7;
  ctx.globalAlpha = 1 - t * t;
  for (let j = -6; j <= 6; j++) {
    for (let i = -6; i <= 6; i++) {
      const d = Math.hypot(i, j) * cell + (hash(i * 13 + seed, j) - 0.5) * 16;
      if (d > r || d < r * (t * 1.25 - 0.35)) continue;
      ctx.fillStyle = cols[Math.min(3, Math.floor((d / r) * 2.6 + t * 1.8))];
      ctx.fillRect(x + i * cell - cell / 2, y + j * cell - cell / 2, cell, cell);
    }
  }
  ctx.globalAlpha = 1;
};

/** Two lines of units trade fire across the zone, then a result plate drops in. */
export const drawBattle = (ctx: CanvasRenderingContext2D, t: number, env: FxEnv, b: BattleScene): void => {
  const { c } = b;
  const ca = factionColor(b.attacker);
  const cd = factionColor(b.defender);
  // The attackers stand on the side they came from.
  const face = b.from && b.from.x > c.x + 5 ? -1 : 1;
  const spare: UnitType[] = b.wet ? ['surface_fleet', 'surface_fleet'] : ['ground_forces', 'ground_forces'];
  const enter = env.still ? 1 : easeOut(span(t, 0, 0.13));
  const fade = 1 - span(t, 0.94, 1);
  const left = lineUp(b.attackerUnits, spare, c.x - face * lerp(170, 52, enter), c.y + 4, face);
  const right = lineUp(b.defenderUnits, spare, c.x + face * 52, c.y + 4, -face);
  const fighting = !env.still && t > 0.13 && t < 0.72;
  const seed = Math.round(c.x * 3 + c.y);

  ctx.globalAlpha = Math.min(1, span(t, 0, 0.1)) * fade;
  hexPath(ctx, c, 0.99);
  ctx.fillStyle = 'rgba(4,10,20,0.86)';
  ctx.fill();
  ctx.lineWidth = Math.max(4, 2 * env.px);
  ctx.strokeStyle = mix('#ff5a48', '#ffd24a', env.still ? 0 : 0.5 + 0.5 * Math.sin(env.ms / 210));
  ctx.stroke();
  ctx.globalAlpha = 1;

  const lose = span(t, 0.72, 0.84);
  const drawSide = (side: Fighter[], color: string, dir: number, won: boolean, id: number): void => {
    side.forEach((u, i) => {
      const volley = Math.sin(env.ms / 90 + i * 2 + id);
      const kick = fighting && volley > 0.8 ? -dir * 4 : 0;
      ctx.globalAlpha = fade * (won ? 1 : 1 - lose * 0.75) * (id === 0 ? Math.min(1, enter * 1.5) : 1);
      drawSprite(ctx, u.type, won ? color : mix(color, '#2a323c', lose * 0.7), u.x + kick, u.y + (won ? 0 : lose * 9), 50, dir < 0);
      ctx.globalAlpha = 1;
    });
  };
  drawSide(right, cd, -face, !b.success, 1);
  drawSide(left, ca, face, b.success, 0);

  if (fighting) {
    // Tracers run all the time; muzzle light is small and soft so that it never strobes.
    for (let i = 0; i < 14; i++) {
      const fromLeft = i % 2 === 0;
      const src = (fromLeft ? left : right)[i % (fromLeft ? left : right).length];
      const dst = (fromLeft ? right : left)[(i * 3 + 1) % (fromLeft ? right : left).length];
      const u = (env.ms / (300 + (i % 4) * 40) + hash(seed, i)) % 1.7;
      const dir = fromLeft ? face : -face;
      const sx = src.x + dir * 22;
      const sy = src.y - 3;
      if (u < 0.12) {
        ctx.fillStyle = 'rgba(255,214,120,0.75)';
        ctx.fillRect(sx - 4, sy - 4, 9, 8);
        ctx.fillRect(sx + dir * 5 - 2, sy - 2, 7, 4);
      }
      if (u >= 1) continue;
      const tail = Math.max(0, u - 0.16);
      const wob = (hash(seed + 9, i) - 0.5) * 22;
      const at = (k: number): Vec => ({ x: lerp(sx, dst.x, k), y: lerp(sy, dst.y + wob, k) - Math.sin(k * Math.PI) * 9 });
      const p = at(u);
      const q = at(tail);
      ctx.strokeStyle = mix(fromLeft ? ca : cd, '#fff2c0', 0.55);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(q.x, q.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      if (u > 0.9) {
        ctx.fillStyle = b.wet ? '#d9f3fb' : '#ffcf7a';
        ctx.fillRect(p.x - 4, p.y - 6, 8, 8);
      }
    }
  }

  if (!env.still) {
    HITS.forEach((h, i) => {
      const u = span(t, h.t, h.t + 0.19);
      if (t < h.t) return;
      const target = (h.side ? right : left)[i % (h.side ? right : left).length];
      const x = target.x + (hash(seed, i + 40) - 0.5) * 14;
      smoke(ctx, x, target.y - 4, span(t, h.t + 0.05, h.t + 0.36), seed + i * 5);
      const bright = u < 1 && env.flash(`hit${i}`);
      blast(ctx, x, target.y - 2, u, seed + i, bright);
      if (bright && u < 0.35) {
        hexPath(ctx, c, 0.99);
        ctx.fillStyle = `rgba(255,236,190,${0.2 * (1 - u / 0.35)})`;
        ctx.fill();
      }
      sparks(ctx, { x, y: target.y }, u, seed + i * 11, 12, 62, ['#ffd24a', '#ff8a3c', '#fff6d0'], 34);
      if (u > 0 && u < 0.6) env.shake(4 * (1 - u / 0.6));
    });
  }

  const mark = env.still ? 1 : span(t, 0.74, 0.84);
  if (mark > 0) {
    const color = b.success ? ca : cd;
    const text = b.success ? 'ATTACK WINS' : 'DEFENCE HOLDS';
    const k = env.still ? 1 : Math.max(0.1, easeOutBack(mark));
    ctx.globalAlpha = fade;
    if (!env.still) ring(ctx, c, 30 + easeOut(span(t, 0.74, 0.94)) * 95, color, 1 - span(t, 0.74, 0.94), 6);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(k, k);
    const size = 23;
    ctx.font = `900 ${size}px system-ui, 'Segoe UI', Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = Math.max(174, ctx.measureText(text).width + 26);
    ctx.fillStyle = 'rgba(4,10,20,0.93)';
    ctx.fillRect(-w / 2, -21, w, 42);
    ctx.fillStyle = color;
    ctx.fillRect(-w / 2, -21, w, 4);
    ctx.fillRect(-w / 2, 17, w, 4);
    ctx.fillStyle = rgba(color, 0.2);
    ctx.fillRect(-w / 2, -17, w, 34);
    outlined(ctx, text, 0, 1, '#ffffff', 4);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
};
