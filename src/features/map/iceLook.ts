import type { GameState } from '../../types/game';
import { breakersNeeded, icebreakersOf, isLockedFor, openRoutes } from '../../game/ice';
import { hexPath, smoothPath } from './geometry';
import type { ZoneGeo } from './geometry';
import { ROUTES } from './land';
import { USUAL } from './looks';
import type { Look } from './looks';
import type { Scene } from './scene';
import { clamp, hash, makeCanvas, rgb, TAU } from './util';
import type { Vec } from './util';

/**
 * How frozen zones and open sea routes look. The plates are painted once, small and blocky like the terrain, and after that
 * copied, so that a frozen zone costs the map one picture.
 */

/** 'shut' stops the player. 'pass' is just as frozen, but the player has the icebreakers. */
export type IceKind = 'shut' | 'pass';

export interface ZoneIce {
  kind: IceKind;
  /** Icebreakers it takes. */
  needed: number;
  /** Icebreakers the player lacks. 0 when it can pass. */
  missing: number;
}

/** What lies on a zone in this state, seen by the player. Null for open water. */
export const zoneIce = (state: GameState, zoneId: string): ZoneIce | null => {
  const needed = breakersNeeded(state, zoneId);
  if (needed === 0) return null;
  const me = state.playerFaction;
  // Without a missing icebreaker nothing is closed: an armed one on the spot keeps a channel open.
  return isLockedFor(state, me, zoneId)
    ? { kind: 'shut', needed, missing: needed - icebreakersOf(state, me) }
    : { kind: 'pass', needed, missing: 0 };
};

/** World units per pixel of the plates: half a terrain pixel, so that they lie on top of it. */
const CELL = 2;
const W = 100;
const H = 88;
/** Different sheets, so that two neighbours never look the same. */
const SHEETS = 5;


/** 0 on the rim of the hex, 1 in its middle. */
const depthAt = (x: number, y: number): number => {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  return 1 - Math.max(ay / 86.6, (ax * 0.866 + ay * 0.5) / 86.6);
};

/** The way a convoy has cut through a sheet: a crooked line from side to side. */
const leadAt = (sheet: number, x: number): number =>
  (sheet % 2 ? 1 : -1) * x * 0.32 + 38 + Math.sin(x / 19 + sheet * 1.7) * 6;

const paint = (sheet: number, kind: IceKind, { ice }: Look): HTMLCanvasElement => {
  const PLATES = ice.plates.map(rgb);
  const [CRACK, LIT, SHADE, LEAD] = [ice.crack, ice.lit, ice.shade, ice.lead].map(rgb);
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const size = 15;
  const plateOf = (px: number, py: number): { id: number; gap: number } => {
    const gx = Math.floor(px / size);
    const gy = Math.floor(py / size);
    let best = 1e9;
    let second = 1e9;
    let id = 0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const cx = gx + i;
        const cy = gy + j;
        const s = cx * 37 + cy * 101 + sheet * 977;
        const d = Math.hypot((cx + 0.12 + hash(s, 1) * 0.76) * size - px, (cy + 0.12 + hash(s, 2) * 0.76) * size - py);
        if (d < best) [second, best, id] = [best, d, s];
        else if (d < second) second = d;
      }
    }
    return { id, gap: second - best };
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const wx = (x + 0.5 - W / 2) * CELL;
      const wy = (y + 0.5 - H / 2) * CELL;
      const depth = depthAt(wx, wy);
      // The sheet ends in a broken edge just inside the border.
      if (depth < 0.055 + hash(x >> 2, (y >> 2) + sheet * 50) * 0.05) continue;
      const { id, gap } = plateOf(x, y);
      const crack = gap < 1.5;
      const lit = !crack && plateOf(x, y - 1.6).gap < 1.5;
      const dark = !crack && !lit && plateOf(x, y + 1.6).gap < 1.5;
      let c = crack ? CRACK : lit ? LIT : dark ? SHADE : PLATES[Math.floor(hash(id, 3) * PLATES.length)];
      // Thick at the rim, thinner under the name and the units.
      const thick = 1 - clamp((depth - 0.1) / 0.42, 0, 1);
      let a = crack ? 0.4 + thick * 0.25 : lit ? 0.4 + thick * 0.55 : 0.2 + thick * 0.68;
      if (kind === 'pass') {
        // Broken up: only the rim keeps thick floes, and the water shows through.
        a *= thick > 0.35 ? 0.62 : 0.34;
        const off = Math.abs(wy - leadAt(sheet, wx));
        const half = 8 + hash(x >> 1, sheet) * 4;
        if (off < half) {
          c = LEAD;
          a = 0.86;
          // Broken pieces float in the channel.
          if (hash(x >> 1, (y >> 1) + sheet * 9) > 0.86) [c, a] = [PLATES[2], 0.9];
        } else if (off < half + 3) [c, a] = [LIT, 0.8];
      }
      const o = (y * W + x) * 4;
      img.data[o] = c[0];
      img.data[o + 1] = c[1];
      img.data[o + 2] = c[2];
      img.data[o + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
};

const sheets = new Map<string, HTMLCanvasElement>();

export const iceSheet = (geo: ZoneGeo, kind: IceKind, look: Look = USUAL): HTMLCanvasElement => {
  const sheet = Math.floor(hash(Math.round(geo.c.x), Math.round(geo.c.y)) * SHEETS);
  const key = `${sheet}${kind}${look.id}`;
  let picture = sheets.get(key);
  if (!picture) sheets.set(key, (picture = paint(sheet, kind, look)));
  return picture;
};

/** Pack ice over a zone. World units. */
export const drawPackIce = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, kind: IceKind, look: Look = USUAL): void => {
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(iceSheet(geo, kind, look), geo.c.x - (W * CELL) / 2, geo.c.y - (H * CELL) / 2, W * CELL, H * CELL);
  ctx.imageSmoothingEnabled = smooth;
  if (kind !== 'shut') return;
  // A second rim, like a lid on a jar: shut zones have it and passable ones do not.
  ctx.lineJoin = 'round';
  hexPath(ctx, geo.c, 0.885);
  ctx.strokeStyle = look.ice.rimEdge;
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = look.ice.rim;
  ctx.lineWidth = 3.4;
  ctx.stroke();
};

// ---------------------------------------------------------------- sea routes

const lanes = new Map<string, Vec[]>();

/** The way ships take along a named route, in world units. Empty for a route this map does not know. */
export const lanePath = (routeId: string): Vec[] => {
  let path = lanes.get(routeId);
  if (!path) {
    const lane = ROUTES.find(r => r.route === routeId);
    lanes.set(routeId, (path = lane ? smoothPath(lane.pts.map(([x, y]) => ({ x, y })), 10) : []));
  }
  return path;
};

export const tracePath = (ctx: CanvasRenderingContext2D, path: Vec[]): void => {
  ctx.beginPath();
  path.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
};

/** Routes that are open for good: one calm line, drawn once, under the borders and everything that stands on a zone. */
export const drawRoutes = (ctx: CanvasRenderingContext2D, scene: Scene, px: number): void => {
  // On a full board the lanes are the first to step back: they are where they were last turn.
  ctx.globalAlpha = scene.busy ? 0.5 : 1;
  openRoutes(scene.iceState).filter(route => !scene.unopened.has(route.id)).forEach(route => {
    const path = lanePath(route.id);
    if (path.length === 0) return;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    tracePath(ctx, path);
    ctx.strokeStyle = scene.look.route.bed;
    ctx.lineWidth = Math.max(9, 5 * px);
    ctx.stroke();
    ctx.strokeStyle = scene.look.route.line;
    ctx.lineWidth = Math.max(3.4, 1.9 * px);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
};

/** Points round a zone where its ice breaks. The same ones every time. */
export const shardsOf = (geo: ZoneGeo): { a: number; r: number; size: number; tone: number }[] =>
  Array.from({ length: 16 }, (_, i) => {
    const seed = Math.round(geo.c.x * 3 + geo.c.y);
    return {
      a: ((i + hash(seed, i) * 0.8) / 16) * TAU, r: 22 + hash(seed, i + 40) * 52, size: 13 + hash(seed, i + 80) * 15, tone: i % 3,
    };
  });
