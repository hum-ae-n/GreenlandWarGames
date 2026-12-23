import type { HexCoord, MapZone } from '../../types/game';
import { pathBetween } from '../../game/adjacency';
import type { Vec } from './util';

/**
 * World space: the pole is 0,0, a zone hex has radius 100, y grows downwards.
 * The camera turns world units into screen pixels.
 */
export const HEX = 100;
export const HEX_H = Math.sqrt(3) * HEX;
/** Half size of the drawn world. */
export const WORLD_X = 1400;
export const WORLD_Y = 1300;

export const hexToWorld = (hex: HexCoord): Vec => ({
  x: HEX * 1.5 * hex.q,
  y: HEX_H * (hex.r + hex.q / 2),
});

export const worldToHex = (p: Vec): HexCoord => {
  const q = ((2 / 3) * p.x) / HEX;
  const r = p.y / HEX_H - q / 2;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(-q - r);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs + q + r);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
};

/** Corner i sits at 60 * i degrees. Edge i joins corner i and corner i + 1. */
export const CORNERS: Vec[] = Array.from({ length: 6 }, (_, i) => ({
  x: HEX * Math.cos((i * Math.PI) / 3),
  y: HEX * Math.sin((i * Math.PI) / 3),
}));

/** Hex step across edge i. */
export const EDGE_STEPS: HexCoord[] = [
  { q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 },
  { q: -1, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 },
];

export const hexPath = (ctx: CanvasRenderingContext2D, c: Vec, scale = 1): void => {
  ctx.beginPath();
  CORNERS.forEach((k, i) => {
    if (i === 0) ctx.moveTo(c.x + k.x * scale, c.y + k.y * scale);
    else ctx.lineTo(c.x + k.x * scale, c.y + k.y * scale);
  });
  ctx.closePath();
};

export interface ZoneGeo {
  id: string;
  c: Vec;
  /** Zone id across each edge, or null at the rim of the board. */
  across: (string | null)[];
}

const key = (h: HexCoord): string => `${h.q},${h.r}`;

/** Positions and neighbours of every zone. Zones never move, so this is built once per match. */
export class Board {
  readonly zones: ZoneGeo[];
  private byId = new Map<string, ZoneGeo>();
  private byHex = new Map<string, string>();

  constructor(zones: Record<string, MapZone>) {
    const list = Object.values(zones);
    list.forEach(z => this.byHex.set(key(z.hex), z.id));
    this.zones = list.map(z => ({
      id: z.id,
      c: hexToWorld(z.hex),
      across: EDGE_STEPS.map(s => this.byHex.get(key({ q: z.hex.q + s.q, r: z.hex.r + s.r })) ?? null),
    }));
    this.zones.forEach(z => this.byId.set(z.id, z));
  }

  get(id: string | null | undefined): ZoneGeo | undefined {
    return id ? this.byId.get(id) : undefined;
  }

  zoneAt(p: Vec): string | null {
    return this.byHex.get(key(worldToHex(p))) ?? null;
  }

  /** Corners of a travel path, filling in zones when two steps are not neighbours. */
  route(ids: string[]): Vec[] {
    const full: string[] = [];
    ids.forEach((id, i) => {
      const prev = this.get(ids[i - 1]);
      if (prev && !prev.across.includes(id) && prev.id !== id) {
        full.push(...pathBetween(prev.id, id).slice(1, -1));
      }
      full.push(id);
    });
    return full.map(id => this.get(id)?.c).filter((c): c is Vec => !!c);
  }
}

/** Smooth curve through points, sampled into short straight steps. */
export const smoothPath = (pts: Vec[], stepsPerLeg = 14): Vec[] => {
  if (pts.length < 2) return pts.slice();
  const out: Vec[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[i];
    const c = pts[i + 1];
    const d = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < stepsPerLeg; s++) {
      const t = s / stepsPerLeg;
      const f = (p: number, q: number, r: number, u: number) =>
        0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - u) * t * t + (3 * q - p - 3 * r + u) * t * t * t);
      out.push({ x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};

/** Point and heading at fraction t of a sampled path. */
export const along = (path: Vec[], t: number): Vec & { angle: number } => {
  if (path.length < 2) return { ...(path[0] ?? { x: 0, y: 0 }), angle: 0 };
  const f = Math.max(0, Math.min(0.99999, t)) * (path.length - 1);
  const i = Math.floor(f);
  const a = path[i];
  const b = path[i + 1];
  const u = f - i;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, angle: Math.atan2(b.y - a.y, b.x - a.x) };
};
