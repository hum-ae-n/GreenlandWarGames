import type { GameState } from '../../types/game';
import { breakersNeeded, isLockedFor, openRoutes } from '../../game/ice';
import { hexPath, smoothPath } from './geometry';
import type { ZoneGeo } from './geometry';
import { ROUTES } from './land';
import type { Scene } from './scene';
import { clamp, hash, makeCanvas, rgb, TAU } from './util';
import type { Rgb, Vec } from './util';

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
}

/** What lies on a zone in this state, seen by the player. Null for open water. */
export const zoneIce = (state: GameState, zoneId: string): ZoneIce | null => {
  const needed = breakersNeeded(state, zoneId);
  return needed === 0 ? null : { kind: isLockedFor(state, state.playerFaction, zoneId) ? 'shut' : 'pass', needed };
};

/** World units per pixel of the plates: half a terrain pixel, so that they lie on top of it. */
const CELL = 2;
const W = 100;
const H = 88;
/** Different sheets, so that two neighbours never look the same. */
const SHEETS = 5;

const PLATES: Rgb[] = ['#b9d9e8', '#cbe6f1', '#dcf1f8', '#a9cddf'].map(rgb);
const CRACK = rgb('#3d7494');
const LIT = rgb('#ffffff');
const SHADE = rgb('#82aec6');
const LEAD = rgb('#0f3a58');

/** 0 on the rim of the hex, 1 in its middle. */
const depthAt = (x: number, y: number): number => {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  return 1 - Math.max(ay / 86.6, (ax * 0.866 + ay * 0.5) / 86.6);
};

/** The way a convoy has cut through a sheet: a crooked line from side to side. */
const leadAt = (sheet: number, x: number): number =>
  (sheet % 2 ? 1 : -1) * x * 0.32 + 38 + Math.sin(x / 19 + sheet * 1.7) * 6;

const paint = (sheet: number, kind: IceKind): HTMLCanvasElement => {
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
        a *= 0.66;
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

export const iceSheet = (geo: ZoneGeo, kind: IceKind): HTMLCanvasElement => {
  const sheet = Math.floor(hash(Math.round(geo.c.x), Math.round(geo.c.y)) * SHEETS);
  const key = `${sheet}${kind}`;
  let picture = sheets.get(key);
  if (!picture) sheets.set(key, (picture = paint(sheet, kind)));
  return picture;
};

/** Pack ice over a zone. World units. */
export const drawPackIce = (ctx: CanvasRenderingContext2D, geo: ZoneGeo, kind: IceKind): void => {
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(iceSheet(geo, kind), geo.c.x - (W * CELL) / 2, geo.c.y - (H * CELL) / 2, W * CELL, H * CELL);
  ctx.imageSmoothingEnabled = smooth;
  if (kind !== 'shut') return;
  // A second rim, like a lid on a jar: shut zones have it and passable ones do not.
  ctx.lineJoin = 'round';
  hexPath(ctx, geo.c, 0.885);
  ctx.strokeStyle = 'rgba(20,62,90,0.55)';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244,252,255,0.95)';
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

/** Routes that are open for good: a buoyed channel, drawn once with the zones. */
export const drawRoutes = (ctx: CanvasRenderingContext2D, scene: Scene, px: number): void => {
  openRoutes(scene.iceState).filter(route => !scene.unopened.has(route.id)).forEach(route => {
    const path = lanePath(route.id);
    if (path.length === 0) return;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    tracePath(ctx, path);
    ctx.strokeStyle = 'rgba(6,26,44,0.5)';
    ctx.lineWidth = Math.max(9, 5 * px);
    ctx.stroke();
    ctx.setLineDash([0.1, 17]);
    ctx.strokeStyle = 'rgba(126,240,232,0.95)';
    ctx.lineWidth = Math.max(5, 2.8 * px);
    ctx.stroke();
    ctx.setLineDash([]);
  });
  ctx.lineCap = 'butt';
};

/** A dot with a number: how many icebreakers this zone asks for. Screen pixels. */
export const drawIceBadge = (
  ctx: CanvasRenderingContext2D, needed: number, x: number, y: number, r: number, flake: (x: number, y: number, size: number) => void,
): void => {
  const size = clamp(r * 0.135, 9, 16);
  const text = String(needed);
  ctx.font = `800 ${size}px system-ui, 'Segoe UI', Roboto, sans-serif`;
  const w = size * 1.75 + ctx.measureText(text).width;
  const h = size * 1.5;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = '#0c2f4a';
  ctx.strokeStyle = '#eefaff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fill();
  flake(x - w / 2 + size * 0.78, y, size * 1.05);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x - w / 2 + size * 1.42, y + 0.5);
};

/** Points round a zone where its ice breaks. The same ones every time. */
export const shardsOf = (geo: ZoneGeo): { a: number; r: number; size: number; tone: number }[] =>
  Array.from({ length: 16 }, (_, i) => {
    const seed = Math.round(geo.c.x * 3 + geo.c.y);
    return {
      a: ((i + hash(seed, i) * 0.8) / 16) * TAU, r: 22 + hash(seed, i + 40) * 52, size: 13 + hash(seed, i + 80) * 15, tone: i % 3,
    };
  });
