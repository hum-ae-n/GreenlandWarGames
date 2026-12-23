import { drawSprite } from '../map/sprites';
import { TAU, clamp, easeIn, easeInOut, easeOut, hash, lerp, makeCanvas, mix, rgba, span } from '../map/util';
import type { OperationStance, OperationType, UnitType } from '../../game/military';
import { ENTER_MS, FORT, SURPRISE_MS, isNaval } from './battlePlan';
import type { BattlePlan, Fighter, Ground, Shot, SideId } from './battlePlan';

/** Draws the battle in chunky pixels. One unit here is two or so pixels on screen. */

export interface StageScene {
  w: number;
  h: number;
  ground: Ground;
  /** Varies the scenery from zone to zone. */
  seed: number;
  attackers: Fighter[];
  defenders: Fighter[];
  plan: BattlePlan;
  operation: OperationType;
  stance: OperationStance;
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

/** Where the beach begins in a landing. */
const shoreAt = (s: StageScene, y: number): number =>
  Math.round(s.w * (0.34 + ((y - horizon(s)) / s.h) * 0.08) + Math.sin(y / 5 + s.seed) * 2);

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
    // A landing starts on open water: the left part of the coast is sea.
    if (s.ground === 'coast' && s.operation === 'invasion') {
      for (let y = line + 4; y < s.h; y++) {
        const edge = shoreAt(s, y);
        rect(mix('#1d5677', '#0f3350', Math.floor(((y - line) / (s.h - line)) * 5) / 5), 0, y, edge, 1);
        rect('#e4f3f8', edge, y, 3, 1);
        rect('#7fb6cf', edge - 4 - hash(y, 3) * 5, y, 4, 1);
      }
    }
    const crack = s.ground === 'ice' ? '#5d93b0' : '#8fa9b8';
    for (let i = 0; i < 11; i++) {
      let x = (s.ground === 'coast' && s.operation === 'invasion' ? 0.45 + hash(s.seed + 6, i) * 0.55 : hash(s.seed + 6, i)) * s.w;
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
        const x = (s.operation === 'invasion' ? 0.45 + hash(s.seed + 8, i) * 0.55 : hash(s.seed + 8, i)) * s.w;
        const y = line + 14 + hash(s.seed + 9, i) * (s.h - line - 22);
        rect('#53606c', x, y, 6, 4);
        rect('#74838f', x + 1, y, 4, 1);
        rect('#f5fafc', x + 1, y - 1, 3, 1);
      }
    }
  }
  return canvas;
};

/** Two columns, up to three rows deep, the front one facing the enemy. A blockade stands in one line instead. */
const placeSide = (list: Fighter[], s: StageScene, dir: 1 | -1): Map<string, Spot> => {
  const shown = list.slice(0, MAX_SHOWN);
  const small = s.w < 240;
  const scale = shown.length <= 2 && !small ? 3 : 2;
  const size = 18 * scale;
  const cordon = s.operation === 'blockade' && dir === 1 && shown.length > 1;
  const rows = cordon ? Math.min(3, shown.length) : Math.ceil(shown.length / 2);
  const top = horizon(s) + (rows > 2 ? 20 : 26);
  const deep = s.h - 12 - top;
  const bold = dir === 1 ? (s.stance === 'all_out' ? 0.04 : s.stance === 'cautious' ? -0.03 : 0) : 0;
  const middle = s.w * (dir === 1 ? (cordon ? 0.32 : 0.24) + bold : s.plan.fort ? 0.7 : 0.76);
  const gap = Math.min(size * 1.12, s.w * (small ? 0.2 : 0.16));
  return new Map(shown.map((f, i) => {
    const row = cordon ? i % 3 : Math.floor(i / 2);
    const alone = i === shown.length - 1 && i % 2 === 0;
    const column = cordon ? (i < 3 ? 0.3 : -0.7) : alone ? 0 : i % 2 === 0 ? 0.5 : -0.5;
    const y = rows === 1 ? top + deep * 0.55 + (column < 0 ? 9 : 0) : top + (deep * row) / (rows - 1) + (column < 0 ? 5 : 0);
    return [f.key, { x: middle + dir * (column * gap + (row % 2) * 6), y: Math.round(y), size }];
  }));
};

const drawFort = (ctx: CanvasRenderingContext2D, x: number, y: number, color: string, ruin: number, k: number, flag: string): void => {
  // The old flag comes down, then the new one goes up.
  const raise = Math.abs(1 - ruin * 2);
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
  const cloth = ruin < 0.5 ? color : flag;
  rect(cloth, 1, -26 + (1 - raise) * 12, 11, 7);
  rect(mix(cloth, '#ffffff', 0.4), 1, -26 + (1 - raise) * 12, 11, 1);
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

/** Marks the line of a blockade. */
const drawBuoy = (ctx: CanvasRenderingContext2D, x: number, y: number, color: string, lit: boolean): void => {
  const rect = (fill: string, dx: number, dy: number, w: number, h: number): void => {
    ctx.fillStyle = fill;
    ctx.fillRect(Math.round(x + dx), Math.round(y + dy), w, h);
  };
  rect('#07111f', -3, -7, 7, 8);
  rect(color, -2, -6, 5, 6);
  rect('#ffffff', -2, -4, 5, 1);
  rect(lit ? '#fff3c4' : '#7c5a2a', -1, -9, 3, 2);
};

/** Prepares everything that does not move, and returns the painter of one moment. */
export const createStage = (s: StageScene) => {
  const { plan, operation } = s;
  const { shots, ends, fort } = plan;
  const backdrop = paintBackdrop(s);
  const spots = new Map([...placeSide(s.attackers, s, 1), ...placeSide(s.defenders, s, -1)]);
  const small = s.w < 240;
  const line = horizon(s);
  const alone = s.defenders.length === 0;
  const fortSpot: Spot = alone
    ? { x: s.w * 0.76, y: line + (s.h - line) * 0.52, size: 60 }
    : { x: s.w * (small ? 0.88 : 0.92), y: line + 15, size: 34 };
  const fortScale = alone ? (small ? 1.8 : 2.6) : small ? 1 : 1.4;
  const units = [...s.attackers, ...s.defenders]
    .filter(f => spots.has(f.key))
    .sort((a, b) => spots.get(a.key)!.y - spots.get(b.key)!.y);
  const chase = operation === 'intercept';
  const raids = plan.volleys.filter(v => v.side === 'attacker').map(v => v.at);
  const fallen = (f: Fighter, ms: number): boolean => !!f.loss?.destroyed && ms >= (ends.get(f.key) ?? plan.close);
  const wonBy = (side: SideId): boolean => (side === 'attacker') === s.success;

  interface Pose { x: number; y: number; flip: boolean }

  /**
   * Where a unit is at a moment. This is what tells the four operations apart: a landing pushes on, a strike passes
   * over, a blockade closes a line, an interception is a chase.
   */
  const poseOf = (f: Fighter, ms: number): Pose => {
    const spot = spots.get(f.key)!;
    const mine = f.side === 'attacker';
    const dir = mine ? 1 : -1;
    const enter = easeOut(span(ms, 0, ENTER_MS));
    const after = span(ms, plan.close - 60, plan.stamp + 260);
    const won = wonBy(f.side);
    const air = f.type === 'aircraft';
    let x = spot.x - dir * (1 - enter) * s.w * 0.45;
    let y = spot.y;
    let flip = mine ? false : !chase;
    // A wreck stays where it went down.
    const t = fallen(f, ms) ? ends.get(f.key)! : ms;

    if (operation === 'invasion' && mine) {
      raids.forEach(at => { x += easeOut(span(t, at + 60, at + 420)) * s.w * 0.035; });
    }
    if (operation === 'strike' && mine && air && !fallen(f, ms)) {
      // Over the target, out on the far side, and back in from behind.
      raids.forEach((at, i) => {
        const u = span(ms, at - 60, at + 860);
        if (u <= 0 || u >= 1) return;
        const last = i === raids.length - 1;
        const out = s.w - spot.x + 50;
        if (last && !s.success) x += Math.sin(u * Math.PI) * s.w * 0.24;
        else x = u < 0.72 ? spot.x + (u / 0.72) * out : lerp(-50, spot.x, easeOut((u - 0.72) / 0.28));
        y -= Math.sin(Math.min(1, u * 1.4) * Math.PI) * 10;
      });
    }
    if (chase && !fallen(f, ms)) {
      // Both race to the right; whoever pulls ahead shows before the end.
      const lead = span(ms, ENTER_MS, plan.close);
      x += Math.sin(ms / 420 + spot.y) * 3 + (mine ? (s.success ? 0.07 : 0.02) * lead * s.w : 0);
    }

    if (after > 0 && !fallen(f, ms)) {
      const go = easeIn(after);
      if (mine) {
        if (operation === 'invasion') {
          if (won) x += easeOut(after) * s.w * (s.captured ? 0.15 : 0.05);
          else { x -= go * s.w * 0.4; flip = true; }
        } else if (operation === 'strike') {
          if (!won) { x -= go * s.w * (air ? 0.5 : 0.12); flip = true; }
        } else if (operation === 'blockade') {
          if (!won) { x -= go * s.w * 0.22; flip = true; }
        } else if (!won) x -= go * s.w * 0.3;
        else x += easeOut(after) * s.w * 0.05;
      } else if (!won) {
        // Beaten defenders of a struck zone have nowhere to go: they stay and smoke.
        if (operation === 'invasion' || chase) { x += go * s.w * 0.5; flip = false; }
        else if (operation === 'blockade') { x += go * s.w * 0.1; flip = false; }
      } else if (operation !== 'strike') {
        x -= easeOut(after) * s.w * 0.05;
      }
    }
    return { x, y, flip };
  };

  /** The point a shot leaves from or strikes, at the moment it does. */
  const bodyOf = (key: string, ms: number): { x: number; y: number } => {
    const unit = units.find(u => u.key === key);
    if (key === FORT || !unit) {
      return units.length > 0 && key !== FORT ? { ...spots.get(units[0].key)! } : { x: fortSpot.x, y: fortSpot.y - 6 * fortScale };
    }
    const pose = poseOf(unit, ms);
    return { x: pose.x, y: pose.y - spots.get(key)!.size * (0.3 + (LIFT[unit.type] ?? 0)) };
  };

  const drawUnit = (ctx: CanvasRenderingContext2D, f: Fighter, ms: number, busy: boolean): void => {
    const spot = spots.get(f.key)!;
    const color = s.colors[f.side];
    const lostAt = ends.get(f.key) ?? plan.close;
    const down = f.loss?.destroyed ? easeIn(span(ms, lostAt, lostAt + 620)) : 0;
    const pose = poseOf(f, ms);
    const place = { ...spot, x: pose.x, y: pose.y };
    const afloat = operation === 'invasion' && s.ground === 'coast' && pose.x < shoreAt(s, pose.y);
    drawFooting(ctx, f.type, place, afloat ? 'water' : s.ground);
    const face = f.side === 'attacker' ? 1 : -1;
    const recoil = shots.some(shot => shot.from === f.key && ms >= shot.at && ms < shot.at + 90) ? -2 * face : 0;
    // Each hit throws it back, the last one furthest.
    const knock = shots.reduce((push, shot) => {
      if (shot.to !== f.key || ms < shot.land || ms > shot.land + 260) return push;
      return push - face * (shot.big ? 7 : 4) * (1 - easeOut((ms - shot.land) / 260));
    }, 0);
    const struck = shots.some(shot => shot.to === f.key && ms >= shot.land && ms < shot.land + 110);
    const bob = busy ? Math.sin(ms / 330 + spot.y) * (isNaval(f.type) ? 1 : f.type === 'aircraft' ? 2 : 0) : 0;
    const height = spot.size * 0.62;
    const y = pose.y - height / 2 - spot.size * (LIFT[f.type] ?? 0) + bob + 2;
    if (chase && busy && isNaval(f.type) && down === 0) {
      ctx.fillStyle = 'rgba(228,243,248,0.8)';
      for (let i = 0; i < 6; i++) {
        const u = (ms / 260 + i / 6) % 1;
        ctx.fillRect(Math.round(pose.x - spot.size * (0.45 + u * 0.55)), Math.round(pose.y - 1 + (i % 3) * 2), Math.round(7 - u * 5), 1);
      }
    }
    ctx.globalAlpha = 1 - down * 0.45;
    const x = Math.round(pose.x + recoil + knock);
    const top = Math.round(y + down * spot.size * (f.type === 'aircraft' ? 0.62 : 0.2));
    const tint = struck ? '#ffffff' : down > 0 ? mix(color, '#232b35', Math.ceil(down * 4) / 5) : color;
    if (down > 0) {
      // It rolls over and goes down by the bow.
      ctx.save();
      ctx.translate(x, top);
      ctx.rotate(face * down * (f.type === 'ground_forces' ? 0.16 : 0.34));
      drawSprite(ctx, f.type, tint, 0, 0, spot.size, pose.flip);
      ctx.restore();
    } else drawSprite(ctx, f.type, tint, x, top, spot.size, pose.flip);
    ctx.globalAlpha = 1;
    if (f.loss && ms > (ends.get(f.key) ?? 0) && (f.loss.destroyed || f.loss.damage >= 12)) {
      drawSmoke(ctx, x - 3, y - 2, ms, Math.round(spot.x + spot.y));
    }
    if (f.loss?.destroyed && ms > lostAt && ms < lostAt + 900) {
      drawBurst(ctx, x + 6, y - 4, (ms - lostAt - 160) / 560, true, false, 401);
      drawBurst(ctx, x - 8, y + 2, (ms - lostAt - 320) / 560, true, false, 433);
    }
  };

  const drawShot = (ctx: CanvasRenderingContext2D, shot: Shot, index: number, ms: number): void => {
    const done = shot.big || shot.kind !== 'shell' ? 560 : 380;
    if (ms < shot.at || ms > shot.land + done) return;
    const dir = shot.side === 'attacker' ? 1 : -1;
    const aim = shot.to ? bodyOf(shot.to, shot.land) : {
      x: s.w * (0.5 + dir * (0.14 + hash(index, 11) * 0.3)),
      y: line + 14 + hash(index, 12) * (s.h - line - 24),
    };
    const from = bodyOf(shot.from, shot.at);
    const tx = aim.x + (hash(index, 13) - 0.5) * 12;
    let ty = aim.y + (hash(index, 14) - 0.5) * 7;
    let sx = from.x + dir * 14;
    let sy = from.y;
    if (shot.kind === 'bomb') {
      // Let go just short of the target, from the height the plane flies at.
      sx = tx - 30;
      sy = Math.min(sy, line - 2);
    }
    if (shot.stopped) ty = Math.min(ty, line - 4 - hash(index, 15) * 16);
    const arc = shot.kind === 'missile' ? (operation === 'strike' ? s.h * 0.24 : 26) : shot.kind === 'shell' ? 9 : 0;
    const color = mix(s.colors[shot.side], '#fff2c0', 0.6);
    if (ms < shot.at + 90 && shot.kind !== 'bomb') {
      ctx.fillStyle = 'rgba(255,214,120,0.9)';
      ctx.fillRect(Math.round(sx - 1), Math.round(sy - 4), 8, 8);
    }
    if (ms < shot.land) {
      const t = (ms - shot.at) / (shot.land - shot.at);
      const long = shot.kind === 'missile' ? 9 : shot.kind === 'torpedo' ? 8 : 4;
      for (let k = long - 1; k >= 0; k--) {
        const u = clamp(t - k * 0.045, 0, 1);
        const x = lerp(sx, tx, u);
        const y = shot.kind === 'bomb' ? lerp(sy, ty, u * u)
          : shot.kind === 'torpedo' ? lerp(sy + 9, ty + 7, u) + Math.sin(u * 18) : lerp(sy, ty, u) - Math.sin(u * Math.PI) * arc;
        const head = k === 0;
        ctx.fillStyle = shot.kind === 'torpedo' ? rgba('#eaf7fb', 0.95 - k * 0.1)
          : head ? '#fffbe6' : rgba(shot.kind === 'missile' && k > 2 ? '#c3ccd4' : color, 1 - k * 0.09);
        const size = head || shot.kind === 'missile' ? 3 : 2;
        ctx.fillRect(Math.round(x), Math.round(y), shot.kind === 'torpedo' ? 5 : size, size);
      }
      return;
    }
    const boom = (ms - shot.land) / done;
    drawBurst(ctx, tx, ty, boom, shot.big, !shot.to && !shot.stopped && (s.ground === 'water' || tx < shoreAt(s, ty) && operation === 'invasion'), index * 17);
    if (shot.big && boom < 0.5) {
      // A ring of pressure: this one counted.
      const r = 6 + easeOut(boom * 2) * 26;
      ctx.fillStyle = `rgba(255,246,208,${0.9 - boom * 1.8})`;
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        ctx.fillRect(Math.round(tx + Math.cos(a) * r), Math.round(ty + Math.sin(a) * r * 0.6), 2, 2);
      }
    }
  };

  const label = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string): void => {
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#07111f';
    ctx.fillStyle = color;
    const half = ctx.measureText(text).width / 2 + 3;
    const px = clamp(x, half, s.w - half);
    ctx.strokeText(text, px, y);
    ctx.fillText(text, px, y);
  };

  /** Each hit throws up its number, and what a unit lost in all stays on it. */
  const drawLosses = (ctx: CanvasRenderingContext2D, ms: number): void => {
    units.forEach(f => {
      if (!f.loss || ms < (ends.get(f.key) ?? plan.close)) return;
      const { x, y } = bodyOf(f.key, ms);
      if (x < 4 || x > s.w - 4) return;
      const pop = 1 + (1 - easeOut(span(ms, ends.get(f.key)!, ends.get(f.key)! + 240))) * 0.7;
      const top = clamp(y - (f.type === 'aircraft' ? 8 : 11), line - 14, s.h - 4);
      label(ctx, f.loss.destroyed ? 'LOST' : `-${f.loss.damage}`, x, top, Math.round((small ? 8.5 : 10) * pop), f.loss.destroyed ? '#ff7a70' : '#ffd24a');
    });
    shots.forEach((shot, i) => {
      const t = span(ms, shot.land, shot.land + 620);
      if (!shot.to || shot.big || shot.amount <= 0 || t <= 0 || t >= 1) return;
      const { x, y } = bodyOf(shot.to, shot.land);
      ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
      label(ctx, `-${shot.amount}`, x + (hash(i, 19) - 0.5) * 14, y - 12 - easeOut(t) * 14, small ? 8 : 9, '#ffffff');
      ctx.globalAlpha = 1;
    });
  };

  /** Merchant ship and buoys: the line a blockade draws, and whether it holds. */
  const cordonX = s.w * 0.5;
  const drawCordon = (ctx: CanvasRenderingContext2D, ms: number): void => {
    const built = span(ms, ENTER_MS * 0.5, ENTER_MS + 500);
    const broken = s.success ? 0 : span(ms, plan.close - 80, plan.stamp + 100);
    for (let i = 0; i < 6; i++) {
      if (built * 6 <= i) continue;
      const y = line + 7 + (i / 5) * (s.h - line - 14);
      const away = broken * (i % 2 ? 26 : -30) * (0.5 + hash(i, 44));
      drawBuoy(ctx, cordonX + Math.sin(y / 11) * 2 + away, y + Math.sin(ms / 300 + i) * 1 + broken * 8, s.colors.attacker, broken === 0 && Math.floor(ms / 260 + i) % 3 === 0);
      if (i > 0 && broken === 0) {
        const before = line + 7 + ((i - 1) / 5) * (s.h - line - 14);
        ctx.fillStyle = rgba(s.colors.attacker, 0.85);
        for (let q = before + 4; q < y - 8; q += 4) ctx.fillRect(Math.round(cordonX + Math.sin(q / 11) * 2), Math.round(q), 1, 2);
      }
    }
    const come = easeOut(span(ms, ENTER_MS, plan.close - 200));
    const leave = span(ms, plan.close - 100, plan.end);
    const near = cordonX + 30;
    const x = lerp(s.w + 30, near, come) + (s.success ? 1 : -1) * easeInOut(leave) * s.w * 0.3;
    const y = line + 10;
    if (x < s.w + 28) {
      drawFooting(ctx, 'surface_fleet', { x, y, size: 30 }, s.ground);
      drawSprite(ctx, 'cargo', '#c9a227', Math.round(x), Math.round(y - 7 + Math.sin(ms / 340)), 30, !(s.success && leave > 0.05));
    }
  };

  /** Floes and streaks racing past: in a chase it is the sea that moves. */
  const drawRush = (ctx: CanvasRenderingContext2D, ms: number, busy: boolean): void => {
    for (let i = 0; i < 9; i++) {
      const depth = hash(i, 51);
      const y = line + 5 + depth * (s.h - line - 10);
      const speed = 0.1 + depth * 0.22;
      const x = s.w + 30 - (((busy ? ms * speed : 0) + hash(i, 52) * (s.w + 60)) % (s.w + 60));
      const wide = 7 + depth * 16;
      if (s.ground !== 'ice') {
        ctx.fillStyle = '#8fc0d4';
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(wide), 3);
      }
      ctx.fillStyle = s.ground === 'ice' ? '#7fb0c8' : '#f1f8fb';
      ctx.fillRect(Math.round(x + 1), Math.round(y - 2), Math.round(wide - 2), 3);
    }
    if (!busy) return;
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    for (let i = 0; i < 16; i++) {
      const y = 10 + hash(i, 54) * (s.h - 16);
      const x = s.w + 40 - ((ms * (0.45 + hash(i, 55) * 0.4) + hash(i, 56) * (s.w + 80)) % (s.w + 80));
      ctx.fillRect(Math.round(x), Math.round(y), 14 + Math.round(hash(i, 57) * 16), 1);
    }
  };

  /** The unexpected gets the stage to itself for a second. */
  const drawSurprise = (ctx: CanvasRenderingContext2D, ms: number, flashes: boolean): void => {
    const surprise = plan.surprise;
    if (!surprise) return;
    const t = span(ms, surprise.at, surprise.at + SURPRISE_MS);
    const { kind, helps } = surprise;
    if (kind === 'storm' && ms > surprise.at) {
      // The blizzard stays, thinner, until the end.
      const force = t < 1 ? Math.min(1, t * 4) : 0.4;
      ctx.fillStyle = `rgba(206,224,236,${0.34 * force})`;
      ctx.fillRect(-6, -6, s.w + 12, s.h + 12);
      ctx.fillStyle = `rgba(255,255,255,${0.9 * force})`;
      for (let i = 0; i < 130; i++) {
        const x = s.w + 20 - ((ms * (0.3 + hash(i, 61) * 0.3) + hash(i, 62) * (s.w + 40)) % (s.w + 40));
        const y = (hash(i, 63) * s.h + ms * 0.09) % s.h;
        ctx.fillRect(Math.round(x), Math.round(y), 4 + Math.round(hash(i, 64) * 6), 1);
      }
      return;
    }
    if (t <= 0 || t >= 1) return;
    const victims = units.filter(f => f.side !== helps && !fallen(f, ms));
    const helped = units.filter(f => f.side === helps && !fallen(f, ms));
    const fade = Math.min(1, t * 6, (1 - t) * 4);
    if (kind === 'critical' || kind === 'friendly') {
      const spot = victims.length > 0 ? bodyOf(victims[0].key, ms) : bodyOf(FORT, ms);
      [0, 0.16, 0.3].forEach((from, i) =>
        drawBurst(ctx, spot.x + (i - 1) * 15, spot.y - 6 + (i % 2) * 8, (t - 0.14 - from) / 0.5, true, false, 700 + i * 37));
      if (flashes && t > 0.14 && t < 0.24) {
        ctx.fillStyle = 'rgba(255,240,205,0.3)';
        ctx.fillRect(-6, -6, s.w + 12, s.h + 12);
      }
      return;
    }
    ctx.globalAlpha = fade;
    if (kind === 'heroic') {
      // Light falls on those who hold.
      helped.forEach(f => {
        const { x, y } = bodyOf(f.key, ms);
        for (let k = 0; k < 4; k++) {
          ctx.fillStyle = `rgba(255,226,140,${0.16 - k * 0.02})`;
          ctx.fillRect(Math.round(x - 12 - k * 3), 0, 24 + k * 6, Math.round(y + 14));
        }
      });
    } else if (kind === 'reinforced') {
      const color = s.colors[helps];
      const dir = helps === 'attacker' ? 1 : -1;
      const base = helps === 'attacker' ? 0 : s.w;
      for (let i = 0; i < 3; i++) {
        const u = easeOut(span(t, i * 0.1, 0.55 + i * 0.1));
        const x = base + dir * (-24 + u * (small ? 44 : 66) - i * 7);
        drawSprite(ctx, i === 1 ? 'aircraft' : 'ground_forces', color, Math.round(x), line + (i === 1 ? -14 : 14 + i * 14), 32, dir < 0);
      }
    } else {
      // Caught off guard, or left with nothing that works.
      victims.forEach(f => {
        const { x, y } = bodyOf(f.key, ms);
        if (kind === 'failure') drawSmoke(ctx, x, y, ms * 1.4, Math.round(x));
        label(ctx, kind === 'ambush' ? '!' : '?', x, y - 14 - Math.abs(Math.sin(t * 9)) * 4, 17, kind === 'ambush' ? '#ff6b61' : '#ffd24a');
      });
    }
    ctx.globalAlpha = 1;
  };

  /** Draws the scene as it is `ms` after the start. */
  return (ctx: CanvasRenderingContext2D, ms: number, options: StageOptions): void => {
    const busy = ms < plan.end;
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    if (options.shake && busy) {
      const jolt = shots.reduce((most, shot) =>
        shot.to && ms >= shot.land && ms < shot.land + 200 ? Math.max(most, (shot.big ? 1 : 0.4) * (1 - (ms - shot.land) / 200)) : most, 0);
      const stamped = ms >= plan.stamp && ms < plan.stamp + 220 ? 1 - (ms - plan.stamp) / 220 : 0;
      const force = Math.max(jolt * 2.6, stamped * 3);
      if (force > 0) ctx.translate(Math.sin(ms / 13) * force, Math.cos(ms / 17) * force);
    }
    ctx.drawImage(backdrop, -4, -4, s.w + 8, s.h + 8);
    if (s.ground === 'water') {
      for (let i = 0; i < 26; i++) {
        const y = line + 3 + ((i * 7.3) % (s.h - line - 5));
        const wide = 4 + ((y - line) / (s.h - line)) * 15;
        const x = (hash(s.seed + 20, i) * s.w + (busy ? ms / (90 - i) : 0)) % (s.w + 20) - 10;
        ctx.fillStyle = 'rgba(165,214,232,0.38)';
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(wide), 1);
      }
    }
    if (chase) drawRush(ctx, ms, busy);
    if (operation === 'blockade') drawCordon(ctx, ms);
    if (fort) {
      const ruin = s.captured ? span(ms, plan.close - 120, plan.stamp + 60) : 0;
      drawFort(ctx, fortSpot.x, fortSpot.y, s.colors.defender, ruin, fortScale, s.colors.attacker);
      if (ms > (ends.get(FORT) ?? Infinity)) drawSmoke(ctx, fortSpot.x - 6, fortSpot.y - 12 * fortScale, ms, 77);
    }
    if (operation === 'strike') {
      // Tracers climb from the ground while the raid is overhead.
      raids.forEach((at, r) => {
        if (ms < at || ms > at + 560) return;
        const source = alone ? fortSpot : spots.get(s.defenders[0].key) ?? fortSpot;
        for (let i = 0; i < 12; i++) {
          const u = ((ms - at) / 300 + hash(i, r + 81)) % 1;
          ctx.fillStyle = `rgba(255,232,160,${0.9 - u * 0.7})`;
          ctx.fillRect(Math.round(source.x + (hash(i, 82) - 0.7) * 70 * u), Math.round(source.y - 12 - u * (source.y - 14)), 1, 4);
        }
      });
    }
    units.forEach(f => drawUnit(ctx, f, ms, busy));
    shots.forEach((shot, i) => drawShot(ctx, shot, i, ms));
    drawSurprise(ctx, ms, options.flashes);
    drawLosses(ctx, ms);
    if (options.flashes) {
      const flash = shots.reduce((most, shot) =>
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
