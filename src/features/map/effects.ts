import type { FactionId } from '../../types/game';
import type { EventData } from '../../game/events';
import type { OperationType, UnitType } from '../../game/military';
import { factionColor } from '../../ui/factionVisuals';
import { ring, sparks } from './fxKit';
import type { FxEnv } from './fxKit';
import { drawBattle } from './battleEffect';
import { along, hexPath, smoothPath } from './geometry';
import type { ZoneGeo } from './geometry';
import { outlined } from './labels';
import type { Scene } from './scene';
import { frostFx, routeFx } from './iceEffects';
import { flashpointFx, musterFx, projectFx } from './objectiveEffects';
import { realmFx } from './realmEffects';
import { landmarkArt } from './landmarkArt';
import { drawSprite } from './sprites';
import { supportFx, voteFx } from './supportEffects';
import { drawBorder, drawOwned, outerEdges } from './staticLayer';
import { effectMs } from './timing';
import { buildFx, chanceFx, dim, incomeFx, linkFx, threatFx, workFx } from './turnEffects';
import type { MapEffect } from './types';
import { easeIn, easeInOut, easeOut, easeOutBack, hash, lerp, mix, rgba, span, TAU } from './util';
import { iceFx, nuclearFx, stormFx } from './wideEffects';
import type { Vec } from './util';

export type WidePicture = 'ice' | 'storm' | 'nuclear';

/** Effects only the turn film uses. */
type FilmEffect =
  | { kind: 'threat'; zoneId: string; fromZoneId?: string; faction: FactionId }
  | { kind: 'link'; fromZoneId: string; zoneId: string; faction: FactionId; tone: 'good' | 'bad' }
  | { kind: 'work'; zoneId: string; faction: FactionId }
  | { kind: 'chance'; zoneId: string }
  | { kind: 'income'; zoneIds: string[]; text: string; faction: FactionId }
  /** Zones that freeze and thaw as the season turns. */
  | { kind: 'frost'; freezes: string[]; thaws: string[] }
  /** A sea route opens for good. */
  | { kind: 'route'; routeId: string }
  /** A power declares what it wants to win by, or is about to win. */
  | { kind: 'realm'; faction: FactionId; zoneIds: string[]; mood: 'ambition' | 'countdown' }
  | { kind: 'wide'; picture: WidePicture; rising: boolean }
  | { kind: 'flashpoint'; zoneId: string; faction: FactionId | null; status: EventData['flashpoint']['status'] }
  /** Forces on their way to a fight, up to the first shots. It knows nothing of the result. */
  | {
    kind: 'muster'; zoneId: string; faction: FactionId; defender: FactionId; operation: OperationType;
    routes: { path: string[]; units: UnitType[] }[];
  };

/** A map effect, with the unit types the turn film knows about. */
export type RichEffect = (MapEffect & { attackerUnits?: UnitType[]; defenderUnits?: UnitType[] }) | FilmEffect;

export interface Fx {
  /** World points the picture is drawn around; it stays within 230 units of them. */
  area: Vec[];
  /** Covers the whole map; `area` is then ignored. */
  wide?: boolean;
  /** Length at normal speed. */
  ms: number;
  /** Moment shown when motion is reduced. */
  stillAt: number;
  draw(ctx: CanvasRenderingContext2D, t: number, env: FxEnv): void;
  /** Changes what the static map shows, at the start and at a later moment. */
  begin?(): void;
  flipAt?: number;
  flip?(): void;
}

type Shape = Omit<Fx, 'ms'>;

const claimFx = (scene: Scene, geo: ZoneGeo, faction: FactionId): Shape => {
  const color = factionColor(faction);
  const c = geo.c;
  return {
    area: [c],
    stillAt: 0.7,
    begin: () => scene.owners.set(geo.id, null),
    flipAt: 0.34,
    flip: () => scene.owners.set(geo.id, faction),
    draw(ctx, t, env) {
      const drop = span(t, 0, 0.3);
      const fade = 1 - span(t, 0.86, 1);
      if (!env.still) {
        const u = span(t, 0.3, 0.75);
        if (u > 0 && u < 1) {
          ring(ctx, c, 30 + easeOut(u) * 130, color, (1 - u) * 0.95, 9 * (1 - u) + 2);
          ring(ctx, c, 10 + easeOut(u) * 92, '#ffffff', (1 - u) * 0.7, 5 * (1 - u) + 1);
        }
        // The zone lights up in its new colour, unless another one just did.
        const glow = span(t, 0.3, 0.52);
        if (glow > 0 && glow < 1 && env.flash('claim')) {
          hexPath(ctx, c, 0.98);
          ctx.fillStyle = rgba(color, Math.sin(glow * Math.PI) * 0.42);
          ctx.fill();
        }
        sparks(ctx, { x: c.x, y: c.y + 28 }, span(t, 0.3, 0.7), Math.round(c.x), 16, 80, [color, '#ffffff', mix(color, '#ffffff', 0.5)], 30);
      }
      ctx.globalAlpha = Math.min(1, drop * 3) * fade;
      // It starts under the upper edge of its own hex: from above, it would seem to mark the zone next door.
      const y = env.still ? c.y - 8 : lerp(c.y - 40, c.y - 8, drop < 1 ? easeIn(drop) : 1) - Math.sin(span(t, 0.3, 0.42) * Math.PI) * 9;
      const size = env.still ? 1 : lerp(0.55, 1, easeOut(drop));
      ctx.fillStyle = 'rgba(3,9,18,0.45)';
      ctx.fillRect(c.x - 34 * drop, c.y + 31, 40 * drop, 6);
      const wave = env.still ? 0 : Math.sin(env.ms / 130) * 1.6;
      drawSprite(ctx, 'flag', color, c.x + wave * 0.4, y, 74 * size + wave);
      ctx.globalAlpha = 1;
    },
  };
};

const captureFx = (
  scene: Scene, geo: ZoneGeo, faction: FactionId, previousOwner: FactionId | null, fromZoneId?: string,
): Shape => {
  const color = factionColor(faction);
  const c = geo.c;
  // The sweep starts at the attacker's zone, or at any neighbour the attacker already owns.
  const near = geo.across.find(n => n !== null && scene.ownerOf(n) === faction);
  const from = (scene.board.get(fromZoneId) ?? scene.board.get(near))?.c ?? { x: c.x * 1.4 + 1, y: c.y * 1.4 };
  const len = Math.hypot(c.x - from.x, c.y - from.y) || 1;
  const dir = { x: (c.x - from.x) / len, y: (c.y - from.y) / len };
  return {
    area: [c],
    stillAt: 0.9,
    begin: () => scene.owners.set(geo.id, previousOwner),
    flipAt: 0.66,
    flip: () => scene.owners.set(geo.id, faction),
    draw(ctx, t, env) {
      const me = faction === scene.state.playerFaction;
      const edges = outerEdges(scene, geo, faction);
      const u = env.still ? 1 : easeInOut(span(t, 0, 0.64));
      const front = lerp(-105, 105, u);
      const angle = Math.atan2(dir.y, dir.x);
      if (t < 0.66 && !env.still) {
        ctx.save();
        hexPath(ctx, c, 1.002);
        ctx.clip();
        ctx.save();
        ctx.beginPath();
        // A ragged front, so the colour floods in rather than wipes.
        const point = (d: number, s: number): [number, number] => [
          c.x + dir.x * d - dir.y * s, c.y + dir.y * d + dir.x * s,
        ];
        ctx.moveTo(...point(-130, -120));
        for (let s = -120; s <= 120; s += 12) {
          ctx.lineTo(...point(front + (hash(s, Math.floor(env.ms / 90)) - 0.5) * 22, s));
        }
        ctx.lineTo(...point(-130, 120));
        ctx.closePath();
        ctx.clip();
        drawOwned(ctx, geo, color, edges, me, env.px, scene.look);
        ctx.restore();
        ctx.translate(c.x + dir.x * front, c.y + dir.y * front);
        ctx.rotate(angle);
        const g = ctx.createLinearGradient(-46, 0, 8, 0);
        g.addColorStop(0, rgba(color, 0));
        g.addColorStop(0.8, rgba(color, 0.75));
        g.addColorStop(1, 'rgba(255,255,255,0.9)');
        ctx.fillStyle = g;
        ctx.fillRect(-46, -130, 54, 260);
        ctx.restore();
        for (let i = 0; i < 12; i++) {
          const s = (hash(i, 77) - 0.5) * 170;
          const j = ((env.ms / 420 + hash(i, 78)) % 1) * 30;
          ctx.fillStyle = i % 2 ? '#ffffff' : color;
          ctx.fillRect(c.x + dir.x * (front + j) - dir.y * s - 2, c.y + dir.y * (front + j) + dir.x * s - 2, 5, 5);
        }
      }
      // The new border runs round the zone.
      const b = span(t, 0.6, 0.95);
      if (b > 0) {
        const glow = env.still ? 0.5 : Math.sin(b * Math.PI);
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = env.still ? 0 : 18;
        ctx.globalAlpha = env.still ? 1 : Math.min(1, glow * 1.6);
        drawBorder(ctx, geo, mix(color, '#ffffff', 0.4 * glow), edges.slice(0, Math.max(1, Math.ceil(edges.length * Math.min(1, b * 2.2)))), true, env.px, scene.look);
        ctx.restore();
        if (!env.still) ring(ctx, c, 40 + easeOut(b) * 90, color, (1 - b) * 0.8, 6 * (1 - b) + 1);
      }
    },
  };
};

const moveFx = (scene: Scene, ids: string[], faction: FactionId, unitType: UnitType): Shape | null => {
  const pts = scene.board.route(ids);
  if (pts.length === 0) return null;
  const path = smoothPath(pts);
  const color = factionColor(faction);
  const air = unitType === 'aircraft';
  const land = unitType === 'ground_forces' || unitType === 'missile_battery';
  const legs = Math.max(1, pts.length - 1);
  return {
    area: path,
    stillAt: 0.75,
    draw(ctx, t, env) {
      const u = easeInOut(span(t, 0.06, 0.86));
      const fade = Math.min(span(t, 0, 0.08), 1 - span(t, 0.92, 1));
      const p = along(path, u);
      ctx.globalAlpha = fade * 0.8;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(5, 2.4 * env.px);
      ctx.setLineDash([10, 9]);
      ctx.beginPath();
      path.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
      ctx.stroke();
      ctx.setLineDash([]);
      const end = path[path.length - 1];
      ctx.globalAlpha = fade;
      ring(ctx, end, 26, color, 0.9, 4);
      // Wake for ships, contrail for aircraft, tracks on land
      const n = air ? 26 : 16;
      for (let i = 1; i <= n; i++) {
        const q = along(path, Math.max(0, u - (i * (air ? 0.022 : 0.016)) / Math.sqrt(legs)));
        if (u <= 0) break;
        const spread = land ? 9 : air ? 7 : 3 + i * 1.5;
        const nx = -Math.sin(q.angle) * spread;
        const ny = Math.cos(q.angle) * spread;
        const s = air ? 5 - i * 0.12 : land ? 4 : 5.5 - i * 0.2;
        ctx.globalAlpha = fade * (1 - i / (n + 1)) * (land ? 0.55 : 0.85);
        ctx.fillStyle = land ? '#0b1624' : '#eef9ff';
        const lift = air ? -20 : 10;
        ctx.fillRect(q.x + nx - s / 2, q.y + ny + lift - s / 2, s, s);
        ctx.fillRect(q.x - nx - s / 2, q.y - ny + lift - s / 2, s, s);
      }
      ctx.globalAlpha = fade * 0.4;
      ctx.fillStyle = '#030912';
      if (air) ctx.fillRect(p.x - 22, p.y + 20, 44, 7);
      ctx.globalAlpha = fade;
      const bob = env.still ? 0 : Math.sin(env.ms / 150) * 2;
      drawSprite(ctx, unitType, color, p.x, p.y - (air ? 20 : 4) + bob, 66, Math.cos(p.angle) < -0.05);
      ctx.globalAlpha = 1;
      if (!env.still) ring(ctx, end, 26 + easeOut(span(t, 0.84, 1)) * 50, color, 1 - span(t, 0.84, 1), 5);
    },
  };
};

const alertFx = (geo: ZoneGeo, tone: 'crisis' | 'discovery' | 'environment'): Shape => {
  const c = geo.c;
  const seed = Math.round(c.x + c.y * 3);
  return {
    area: [c],
    stillAt: 0.6,
    draw(ctx, t, env) {
      const inn = span(t, 0, 0.18);
      const fade = 1 - span(t, 0.85, 1);
      const pop = env.still ? 1 : Math.max(0.05, easeOutBack(inn));
      dim(ctx, geo, 0.6 * inn * fade);
      ctx.save();
      if (tone === 'crisis') {
        // Two slow pulses: never faster than the flash limit.
        const beat = env.still ? 0.4 : (env.ms / 700) % 1;
        hexPath(ctx, c, 0.98);
        ctx.fillStyle = rgba('#ff3b30', (1 - beat) * 0.3 * fade);
        ctx.fill();
        [0, 0.35].forEach(o => {
          const u = env.still ? 0.35 + o : (env.ms / 1100 + o) % 1;
          hexPath(ctx, c, 0.5 + u * 0.75);
          ctx.strokeStyle = rgba('#ff6b61', (1 - u) * fade);
          ctx.lineWidth = 7 * (1 - u) + 1.5;
          ctx.stroke();
        });
        ctx.globalAlpha = fade;
        drawSprite(ctx, 'warning', undefined, c.x, c.y - 4, 74 * pop);
      } else if (tone === 'discovery') {
        ctx.globalAlpha = fade;
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU + (env.still ? 0 : env.ms / 2600);
          const r = 116 * easeOut(inn) * (i % 2 ? 0.75 : 1);
          ctx.fillStyle = 'rgba(255,205,90,0.24)';
          ctx.beginPath();
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(c.x + Math.cos(a - 0.12) * r, c.y + Math.sin(a - 0.12) * r);
          ctx.lineTo(c.x + Math.cos(a + 0.12) * r, c.y + Math.sin(a + 0.12) * r);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
        const rise = env.still ? 0 : lerp(34, 0, easeOut(inn));
        drawSprite(ctx, 'minerals', undefined, c.x, c.y + rise, 62 * pop);
        for (let i = 0; i < 9; i++) {
          const tw = Math.sin(env.ms / 240 + i * 1.7);
          if (tw < 0) continue;
          const x = c.x + (hash(seed, i) - 0.5) * 140;
          const y = c.y + (hash(seed, i + 20) - 0.5) * 120;
          const s = 4 + tw * 7;
          ctx.fillStyle = '#fff3c4';
          ctx.fillRect(x - s, y - 1.5, s * 2, 3);
          ctx.fillRect(x - 1.5, y - s, 3, s * 2);
        }
      } else {
        // A storm turning over the zone
        hexPath(ctx, c, 0.98);
        ctx.fillStyle = `rgba(150,215,245,${0.22 * inn * fade})`;
        ctx.fill();
        for (let i = 0; i < 70; i++) {
          const k = hash(seed, i);
          const r = 18 + k * 92;
          const a = hash(seed + 5, i) * TAU + (env.still ? 0 : env.ms / (260 + r * 7));
          const s = 3 + hash(seed + 6, i) * 5;
          ctx.globalAlpha = fade * inn * (0.4 + hash(seed + 7, i) * 0.6);
          ctx.fillStyle = i % 3 ? '#e8f8ff' : '#7fd0f0';
          ctx.fillRect(c.x + Math.cos(a) * r - s, c.y + Math.sin(a) * r * 0.82 - s / 3, s * 2, s / 1.5);
        }
        ctx.globalAlpha = fade;
        drawSprite(ctx, 'flake', undefined, c.x, c.y, 58 * pop);
      }
      ctx.restore();
    },
  };
};

const TONES = { good: '#7ff0a8', bad: '#ff8178', neutral: '#d6ebff' };

const floatFx = (geo: ZoneGeo, text: string, tone: keyof typeof TONES): Shape => ({
  area: [geo.c],
  stillAt: 0.4,
  draw(ctx, t, env) {
    const size = Math.max(22, 17 * env.px) * (env.still ? 1 : Math.max(0.2, easeOutBack(span(t, 0, 0.18))));
    ctx.globalAlpha = 1 - span(t, 0.65, 1);
    ctx.font = `800 ${size}px system-ui, 'Segoe UI', Roboto, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    outlined(ctx, text, geo.c.x, geo.c.y - 14 - easeOut(t) * 66, TONES[tone], size * 0.24);
    ctx.globalAlpha = 1;
  },
});

const shapeOf = (e: RichEffect, scene: Scene): Shape | null => {
  if (e.kind === 'move') return moveFx(scene, e.path, e.faction, e.unitType);
  if (e.kind === 'wide') {
    return e.picture === 'ice' ? iceFx(scene, e.rising) : e.picture === 'storm' ? stormFx() : nuclearFx(e.rising);
  }
  if (e.kind === 'frost') {
    const zones = (ids: string[]): ZoneGeo[] => ids.map(id => scene.board.get(id)).filter(z => z !== undefined);
    return frostFx(scene, zones(e.freezes), zones(e.thaws));
  }
  if (e.kind === 'route') return routeFx(scene, e.routeId);
  if (e.kind === 'realm') {
    const zones = e.zoneIds.map(id => scene.board.get(id)).filter(z => z !== undefined);
    return zones.length > 0 ? realmFx(e.faction, zones, e.mood) : null;
  }
  if (e.kind === 'income') {
    const zones = e.zoneIds.map(id => scene.board.get(id)).filter(z => z !== undefined);
    return zones.length > 0 ? incomeFx(zones, e.text, e.faction) : null;
  }
  const geo = scene.board.get(e.zoneId);
  if (!geo) return null;
  switch (e.kind) {
    case 'claim': return claimFx(scene, geo, e.faction);
    case 'capture': return captureFx(scene, geo, e.faction, e.previousOwner, e.fromZoneId);
    case 'build': return buildFx(geo, e.faction, e.unitType);
    case 'alert': return alertFx(geo, e.tone);
    case 'float': return floatFx(geo, e.text, e.tone);
    case 'threat': return threatFx(geo, scene.board.get(e.fromZoneId), e.faction, scene.ownerOf(geo.id) === scene.state.playerFaction);
    case 'work': return workFx(geo, e.faction);
    case 'chance': return chanceFx(geo);
    case 'project': return projectFx(geo, e.faction, e.paid, e.stages, e.status);
    case 'landmark': return landmarkArt()?.landmarkFx(scene, geo, e.faction) ?? null;
    case 'support': return supportFx(geo, e.faction, e.from, e.to);
    case 'vote': return voteFx(scene, geo, e.faction, e.previousOwner);
    case 'flashpoint': return flashpointFx(geo, e.faction, e.status);
    case 'muster':
      return musterFx(geo, e.faction, e.defender, e.operation, e.routes.map(r => ({ path: scene.board.route(r.path), units: r.units })));
    case 'link': {
      const from = scene.board.get(e.fromZoneId);
      return from ? linkFx(scene, from, geo, e.faction, e.tone === 'good') : null;
    }
    case 'battle': {
      const near = geo.across.find(n => n !== null && scene.ownerOf(n) === e.attacker);
      const from = (scene.board.get(e.fromZoneId) ?? scene.board.get(near))?.c ?? null;
      const wet = scene.state.zones[geo.id]?.type !== 'territorial';
      return { area: [geo.c], stillAt: 0.9, draw: (ctx, t, env) => drawBattle(ctx, t, env, { ...e, c: geo.c, from, wet }) };
    }
  }
};

/** Turns a request into something that can be drawn, or null when it makes no sense on this map. */
export const createFx = (e: RichEffect, scene: Scene): Fx | null => {
  const shape = shapeOf(e, scene);
  return shape && { ...shape, ms: effectMs(e) };
};
