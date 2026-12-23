import type { UnitType } from '../../game/military';
import { drawSprite } from '../map/sprites';
import { TAU, clamp, easeIn, easeOut, hash, lerp, makeCanvas, mix, rgba, span } from '../map/util';
import { CUES, FORT, isNaval } from './battlePlan';
import type { Fighter, Ground, Shot } from './battlePlan';

/** Draws the battle in chunky pixels. One unit here is two or so pixels on screen. */

export interface StageScene {
  w: number;
  h: number;
  ground: Ground;
  /** Varies the scenery from zone to zone. */
  seed: number;
  attackers: Fighter[];
  defenders: Fighter[];
  shots: Shot[];
  fort: boolean;
  success: boolean;
  captured: boolean;
  colors: { attacker: string; defender: string };
}

export interface StageOptions {
  shake: boolean;
  flashes: boolean;
}

interface Spot {
  x: number;
  /** Where the unit touches the ground. */
  y: number;
  size: number;
}

const MAX_SHOWN = 6;
const GROUND: Record<Ground, { near: string; far: string; sky: [string, string]; hills: string }> = {
  water: { near: '#0f3350', far: '#1d5677', sky: ['#0a1a30', '#3b6a86'], hills: '#1c3b52' },
  ice: { near: '#a9cbdc', far: '#d6e9f0', sky: ['#0b1630', '#46698c'], hills: '#5d83a0' },
  coast: { near: '#b9cfd9', far: '#e2edf1', sky: ['#13213a', '#7f8ba0'], hills: '#3a4c62' },
};

const horizon = (s: StageScene): number => Math.round(s.h * 0.42);

const paintBackdrop = (s: StageScene): HTMLCanvasElement => {
  const canvas = makeCanvas(s.w, s.h);
  const ctx = canvas.getContext('2d')!;
  const look = GROUND[s.ground];
  const line = horizon(s);
  const rect = (color: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  // Sky in flat bands with a checkered seam between them.
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const color = mix(look.sky[0], look.sky[1], i / (bands - 1));
    const y = (line * i) / bands;
    rect(color, 0, y, s.w, line / bands + 1);
    if (i > 0) for (let x = i % 2; x < s.w; x += 2) rect(color, x, y - 1, 1, 1);
  }
  for (let i = 0; i < s.w / 7; i++) rect('#dcecff', hash(s.seed, i) * s.w, hash(s.seed + 1, i) * line * 0.5, 1, 1);
  if (s.ground !== 'coast') {
    for (let x = 0; x < s.w; x++) {
      const y = line * 0.26 + Math.sin(x / 23 + s.seed) * 5 + Math.sin(x / 9) * 2;
      ctx.globalAlpha = 0.2 + 0.12 * Math.sin(x / 6 + s.seed);
      rect('#5be3a4', x, y, 1, 11 + Math.sin(x / 15) * 5);
    }
    ctx.globalAlpha = 1;
  }
  // Far hills with snow on top.
  for (let layer = 0; layer < 2; layer++) {
    const color = mix(look.hills, look.sky[1], layer === 0 ? 0.45 : 0);
    for (let x = 0; x < s.w; x++) {
      const u = x / s.w;
      const height = (Math.abs(Math.sin(u * (7 + layer * 4) + s.seed)) * 0.7 + hash(s.seed + layer, Math.floor(x / 5)) * 0.3)
        * line * (layer === 0 ? 0.34 : 0.2);
      rect(color, x, line - height, 1, height);
      if (height > line * 0.13) rect(mix('#e8f3f8', color, layer === 0 ? 0.5 : 0.2), x, line - height, 1, 2);
    }
  }
  // The ground, darker towards the viewer.
  for (let y = line; y < s.h; y++) rect(mix(look.far, look.near, Math.floor(((y - line) / (s.h - line)) * 6) / 6), 0, y, s.w, 1);
  if (s.ground === 'water') {
    for (let i = 0; i < s.w / 24; i++) {
      const y = line + 6 + hash(s.seed + 4, i) * (s.h - line - 10);
      const wide = 6 + ((y - line) / (s.h - line)) * 20;
      const x = hash(s.seed + 5, i) * s.w;
      rect('#7fb6cf', x, y + 2, wide, 2);
      rect('#e4f3f8', x + 1, y, wide - 3, 2);
    }
  } else {
    const crack = s.ground === 'ice' ? '#5d93b0' : '#8fa9b8';
    for (let i = 0; i < 11; i++) {
      let x = hash(s.seed + 6, i) * s.w;
      let y = line + 3 + hash(s.seed + 7, i) * (s.h - line);
      for (let k = 0; k < 14 && y < s.h; k++) {
        rect(crack, x, y, 2 + hash(i, k) * 3, 1);
        x += (hash(i * 3, k) - 0.4) * 7;
        y += hash(i * 5, k) * 2;
      }
    }
    if (s.ground === 'coast') {
      rect('#2b5c78', 0, line, s.w, 5);
      rect('#8fc3d6', 0, line + 5, s.w, 1);
      for (let i = 0; i < s.w / 30; i++) {
        const x = hash(s.seed + 8, i) * s.w;
        const y = line + 14 + hash(s.seed + 9, i) * (s.h - line - 22);
        rect('#53606c', x, y, 6, 4);
        rect('#74838f', x + 1, y, 4, 1);
        rect('#f5fafc', x + 1, y - 1, 3, 1);
      }
    }
  }
  return canvas;
};

/** Two columns, up to three rows deep, the front one facing the enemy. */
const placeSide = (list: Fighter[], s: StageScene, dir: 1 | -1, crowded: boolean): Map<string, Spot> => {
  const shown = list.slice(0, MAX_SHOWN);
  const small = s.w < 240;
  const scale = shown.length <= 2 && !small ? 3 : 2;
  const size = 18 * scale;
  const rows = Math.ceil(shown.length / 2);
  const top = horizon(s) + (rows > 2 ? 20 : 26);
  const deep = s.h - 12 - top;
  const middle = dir === 1 ? s.w * 0.24 : s.w * (crowded ? 0.71 : 0.76);
  const gap = Math.min(size * 1.12, s.w * (small ? 0.2 : 0.16));
  return new Map(shown.map((f, i) => {
    const row = Math.floor(i / 2);
    const alone = i === shown.length - 1 && i % 2 === 0;
    const column = alone ? 0 : i % 2 === 0 ? 0.5 : -0.5;
    const y = rows === 1 ? top + deep * 0.55 + (column < 0 ? 9 : 0) : top + (deep * row) / (rows - 1) + (column < 0 ? 5 : 0);
    return [f.key, { x: middle + dir * (column * gap + (row % 2) * 6), y: Math.round(y), size }];
  }));
};

const drawFort = (ctx: CanvasRenderingContext2D, x: number, y: number, color: string, ruin: number, k: number): void => {
  const rect = (fill: string, dx: number, dy: number, w: number, h: number): void => {
    ctx.fillStyle = fill;
    ctx.fillRect(Math.round(x + dx * k), Math.round(y + dy * k), Math.ceil(w * k), Math.ceil(h * k));
  };
  const stone = mix('#8795a3', '#39434e', ruin * 0.5);
  rect('#07111f', -15, -11, 30, 12);
  rect(stone, -14, -10, 28, 10);
  rect(mix(stone, '#ffffff', 0.35), -14, -10, 28, 1);
  rect('#07111f', -9, -6, 5, 2);
  rect('#07111f', 3, -6, 5, 2);
  for (let i = 0; i < 4; i++) if (ruin < 0.5 || i % 2 === 0) rect(stone, -13 + i * 8, -13, 4, 3);
  rect('#07111f', -1, -26, 2, 16);
  if (ruin < 1) {
    rect(color, 1, -26 + ruin * 12, 10, 6);
    rect(mix(color, '#ffffff', 0.4), 1, -26 + ruin * 12, 10, 1);
  }
};

/** Ships need water and vehicles need something to stand on. */
const drawFooting = (ctx: CanvasRenderingContext2D, type: UnitType, spot: Spot, ground: Ground): void => {
  const { x, y, size } = spot;
  const strip = (fill: string, w: number, dy: number, h: number): void => {
    ctx.fillStyle = fill;
    ctx.fillRect(Math.round(x - w / 2), Math.round(y + dy), Math.round(w), h);
  };
  if (type === 'aircraft') {
    ctx.fillStyle = 'rgba(4,12,24,0.35)';
    ctx.fillRect(Math.round(x - size * 0.3), y, Math.round(size * 0.6), 3);
  } else if (isNaval(type) && ground !== 'water') {
    strip('#5d93b0', size * 1.18, -6, 11);
    strip('#17496a', size * 1.12, -5, 9);
    strip('#2f7396', size * 0.8, -3, 1);
  } else if (!isNaval(type) && ground === 'water') {
    strip('#6fa9c4', size * 1.1, 0, 6);
    strip('#eaf5f9', size * 1.16, -5, 6);
    strip('#ffffff', size, -6, 1);
  }
};

const LIFT: Partial<Record<UnitType, number>> = { aircraft: 0.62 };

const drawBurst = (ctx: CanvasRenderingContext2D, x: number, y: number, t: number, big: boolean, wet: boolean, seed: number): void => {
  if (t <= 0 || t >= 1) return;
  const reach = (big ? 21 : 12) * easeOut(t);
  const cell = big ? 4 : 3;
  const colors = wet ? ['#ffffff', '#cfeefa', '#7fc4e0'] : ['#fff6d0', '#ffd24a', '#ff8a3c', '#a53a2a'];
  for (let i = 0; i < (big ? 34 : 18); i++) {
    const angle = hash(seed, i) * TAU;
    const far = Math.sqrt(hash(seed + 1, i)) * reach;
    const px = x + Math.cos(angle) * far;
    const py = wet ? y - Math.abs(Math.sin(angle)) * far * 1.3 + t * t * 9 : y + Math.sin(angle) * far * 0.8 - t * 5;
    ctx.globalAlpha = (1 - t) * 0.95;
    ctx.fillStyle = colors[Math.min(colors.length - 1, Math.floor((far / Math.max(1, reach)) * 2 + t * 2))];
    ctx.fillRect(Math.round(px), Math.round(py), cell, cell);
  }
  ctx.globalAlpha = 1;
};

const drawSmoke = (ctx: CanvasRenderingContext2D, x: number, y: number, ms: number, seed: number): void => {
  for (let i = 0; i < 5; i++) {
    const t = (ms / 1100 + hash(seed, i)) % 1;
    const size = 3 + t * 6;
    ctx.globalAlpha = (1 - t) * 0.55;
    ctx.fillStyle = i % 2 ? '#2a333d' : '#56626d';
    ctx.fillRect(Math.round(x + (hash(seed + 1, i) - 0.5) * 9 + t * 7), Math.round(y - t * 26), size, size);
  }
  ctx.globalAlpha = 1;
};

/** Prepares everything that does not move, and returns the painter of one moment. */
export const createStage = (s: StageScene) => {
  const backdrop = paintBackdrop(s);
  const spots = new Map([
    ...placeSide(s.attackers, s, 1, false),
    ...placeSide(s.defenders, s, -1, s.fort),
  ]);
  const small = s.w < 240;
  const fortSpot: Spot = s.defenders.length === 0
    ? { x: s.w * 0.76, y: horizon(s) + (s.h - horizon(s)) * 0.52, size: 60 }
    : { x: s.w * (small ? 0.88 : 0.92), y: horizon(s) + 15, size: 34 };
  const fortScale = s.defenders.length === 0 ? (small ? 1.8 : 2.6) : small ? 1 : 1.4;
  const units = [...s.attackers, ...s.defenders]
    .filter(f => spots.has(f.key))
    .sort((a, b) => spots.get(a.key)!.y - spots.get(b.key)!.y);
  const ends = new Map<string, number>();
  s.shots.forEach(({ to, land }) => { if (to) ends.set(to, Math.max(ends.get(to) ?? 0, land)); });

  /** The point a shot leaves from or strikes. */
  const bodyOf = (key: string): { x: number; y: number } => {
    if (key === FORT) return { x: fortSpot.x, y: fortSpot.y - 6 * fortScale };
    const spot = spots.get(key) ?? [...spots.values()][0] ?? fortSpot;
    const unit = units.find(u => u.key === key);
    return { x: spot.x, y: spot.y - spot.size * (0.3 + (unit ? LIFT[unit.type] ?? 0 : 0)) };
  };

  /** Winners press on and the beaten give ground once the shooting ends. */
  const drift = (f: Fighter, ms: number): number => {
    const dir = f.side === 'attacker' ? 1 : -1;
    const enter = easeOut(span(ms, 0, CUES.enter));
    const after = easeOut(span(ms, CUES.close, CUES.stamp + 200));
    const won = (f.side === 'attacker') === s.success;
    const push = f.side === 'attacker' ? (won ? s.w * (s.captured ? 0.12 : 0.04) : -s.w * 0.07) : won ? 0 : -s.w * 0.06;
    return dir * (-(1 - enter) * s.w * 0.42 + after * push);
  };

  const drawUnit = (ctx: CanvasRenderingContext2D, f: Fighter, ms: number, busy: boolean): void => {
    const spot = spots.get(f.key)!;
    const color = s.colors[f.side];
    const lostAt = ends.get(f.key) ?? CUES.close;
    const sink = f.loss?.destroyed ? easeIn(span(ms, lostAt, lostAt + 700)) : 0;
    const x = spot.x + drift(f, ms);
    const place = { ...spot, x };
    if (sink < 1) drawFooting(ctx, f.type, place, s.ground);
    const recoil = s.shots.some(shot => shot.from === f.key && ms >= shot.at && ms < shot.at + 90) ? (f.side === 'attacker' ? -2 : 2) : 0;
    const struck = s.shots.some(shot => shot.to === f.key && ms >= shot.land && ms < shot.land + 130);
    const bob = busy ? Math.sin(ms / 330 + spot.y) * (isNaval(f.type) ? 1 : f.type === 'aircraft' ? 2 : 0) : 0;
    const height = spot.size * 0.62;
    const y = spot.y - height / 2 - spot.size * (LIFT[f.type] ?? 0) + bob + 2;
    const wreck = sink > 0;
    ctx.globalAlpha = 1 - sink * 0.72;
    drawSprite(ctx, f.type, struck ? '#ffffff' : wreck ? mix(color, '#2a323c', Math.ceil(sink * 4) / 4) : color,
      Math.round(x + recoil), Math.round(y + sink * spot.size * (f.type === 'aircraft' ? 0.6 : 0.16)), spot.size, f.side === 'defender');
    ctx.globalAlpha = 1;
    if (f.loss && ms > (ends.get(f.key) ?? 0) && (f.loss.destroyed || f.loss.damage >= 20)) {
      drawSmoke(ctx, x - 3, y - 2, ms, Math.round(spot.x + spot.y));
    }
  };

  const drawShot = (ctx: CanvasRenderingContext2D, shot: Shot, index: number, ms: number): void => {
    const from = bodyOf(shot.from);
    const dir = shot.side === 'attacker' ? 1 : -1;
    const aim = shot.to ? bodyOf(shot.to) : {
      x: s.w * (0.5 + dir * (0.12 + hash(index, 11) * 0.36)),
      y: horizon(s) + 12 + hash(index, 12) * (s.h - horizon(s) - 22),
    };
    const tx = aim.x + (hash(index, 13) - 0.5) * 12;
    const ty = aim.y + (hash(index, 14) - 0.5) * 7;
    const sx = from.x + dir * 14;
    const arc = shot.big ? 26 : 9;
    const color = mix(s.colors[shot.side], '#fff2c0', 0.6);
    if (ms >= shot.at && ms < shot.at + 90) {
      ctx.fillStyle = 'rgba(255,214,120,0.85)';
      ctx.fillRect(Math.round(sx), Math.round(from.y - 3), 6, 6);
    }
    if (ms >= shot.at && ms < shot.land) {
      const t = (ms - shot.at) / (shot.land - shot.at);
      for (let k = 0; k < (shot.big ? 7 : 4); k++) {
        const u = clamp(t - k * 0.045, 0, 1);
        const x = lerp(sx, tx, u);
        const y = lerp(from.y, ty, u) - Math.sin(u * Math.PI) * arc;
        ctx.fillStyle = k === 0 ? '#fffbe6' : rgba(shot.big && k > 2 ? '#8b97a3' : color, 1 - k * 0.13);
        const size = shot.big ? 3 : 2;
        ctx.fillRect(Math.round(x), Math.round(y), size, size);
      }
    }
    const boom = (ms - shot.land) / (shot.big ? 520 : 380);
    drawBurst(ctx, tx, ty, boom, shot.big && !!shot.to, !shot.to && s.ground === 'water', index * 17);
  };

  const drawLossText = (ctx: CanvasRenderingContext2D, f: Fighter, ms: number): void => {
    const at = ends.get(f.key);
    if (!f.loss || at === undefined) return;
    const t = span(ms, at, at + 1100);
    if (t <= 0 || t >= 1) return;
    const { x, y } = bodyOf(f.key);
    ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#07111f';
    ctx.fillStyle = f.loss.destroyed ? '#ff6b61' : '#ffd24a';
    const text = f.loss.destroyed ? 'LOST' : `-${f.loss.damage}`;
    const ty = y - 14 - easeOut(t) * 16;
    ctx.strokeText(text, x, ty);
    ctx.fillText(text, x, ty);
    ctx.globalAlpha = 1;
  };

  /** Draws the scene as it is `ms` after the start. */
  return (ctx: CanvasRenderingContext2D, ms: number, options: StageOptions): void => {
    const busy = ms < CUES.end;
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    if (options.shake && busy) {
      const jolt = s.shots.reduce((most, shot) =>
        shot.big && shot.to && ms >= shot.land && ms < shot.land + 200 ? Math.max(most, 1 - (ms - shot.land) / 200) : most, 0);
      const stamped = ms >= CUES.stamp && ms < CUES.stamp + 220 ? 1 - (ms - CUES.stamp) / 220 : 0;
      const force = Math.max(jolt * 2, stamped * 3);
      if (force > 0) ctx.translate(Math.sin(ms / 13) * force, Math.cos(ms / 17) * force);
    }
    ctx.drawImage(backdrop, -4, -4, s.w + 8, s.h + 8);
    if (s.ground === 'water') {
      const line = horizon(s);
      for (let i = 0; i < 26; i++) {
        const y = line + 3 + ((i * 7.3) % (s.h - line - 5));
        const wide = 4 + ((y - line) / (s.h - line)) * 15;
        const x = (hash(s.seed + 20, i) * s.w + (busy ? ms / (90 - i) : 0)) % (s.w + 20) - 10;
        ctx.fillStyle = 'rgba(165,214,232,0.38)';
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(wide), 1);
      }
    }
    if (s.fort) {
      const fallen = s.captured ? span(ms, CUES.close - 200, CUES.stamp) : 0;
      drawFort(ctx, fortSpot.x, fortSpot.y, s.colors.defender, fallen, fortScale);
      if (ms > (ends.get(FORT) ?? Infinity)) drawSmoke(ctx, fortSpot.x - 6, fortSpot.y - 12 * fortScale, ms, 77);
    }
    units.forEach(f => drawUnit(ctx, f, ms, busy));
    s.shots.forEach((shot, i) => drawShot(ctx, shot, i, ms));
    units.forEach(f => drawLossText(ctx, f, ms));
    if (options.flashes) {
      const flash = s.shots.reduce((most, shot) =>
        shot.big && shot.to && units.some(u => u.key === shot.to && u.loss?.destroyed) && ms >= shot.land && ms < shot.land + 160
          ? Math.max(most, 1 - (ms - shot.land) / 160) : most, 0);
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,236,196,${0.28 * flash})`;
        ctx.fillRect(-6, -6, s.w + 12, s.h + 12);
      }
    }
    // Light snow in front of everything.
    ctx.fillStyle = 'rgba(240,248,255,0.7)';
    for (let i = 0; i < s.w / 9; i++) {
      const x = (hash(s.seed + 30, i) * s.w + ms / (38 + (i % 5) * 9)) % s.w;
      const y = (hash(s.seed + 31, i) * s.h + ms / (30 + (i % 4) * 8)) % s.h;
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    ctx.restore();
  };
};
