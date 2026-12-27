import type { GameState, Season } from '../../types/game';
import { SEA_ROUTES, breakersNeeded, isRoutePartner, routeOpenedOn, shippingFactor } from '../../game/ice';
import type { Camera } from './camera';
import { along, smoothPath } from './geometry';
import { ROUTES, TOWNS } from './land';
import { USUAL } from './looks';
import type { Look } from './looks';
import type { Scene } from './scene';
import { drawSprite, sprite } from './sprites';
import type { SpriteName } from './sprites';
import { worldTransform } from './staticLayer';
import { coastAt, iceRadius, surfaceAt } from './terrain';
import { clamp, hash, makeCanvas, TAU } from './util';
import type { Vec } from './util';

interface Glint extends Vec {
  phase: number;
  w: number;
}

interface Floe extends Vec {
  sprite: SpriteName;
  size: number;
  phase: number;
}

/** Ships under way on a named route: a busy lane when it earns the player something, otherwise one now and then. */
const TRAFFIC = { pays: 4, open: 1, coast: 1 } as const;

/** The player holds water on this route, or somebody it has papers with does. */
export const routePays = (state: GameState, routeId: string): boolean => {
  const route = SEA_ROUTES.find(r => r.id === routeId);
  const me = state.playerFaction;
  return !!route && (route.zones.some(z => state.zones[z]?.controller === me && shippingFactor(state, me, z) > 0) || isRoutePartner(state, me, route));
};

const AURORA_W = 120;
const AURORA_H = 110;
/** The aurora stands on a ring around the pole, over the land, so that the board stays calm. */
const AURORA_HALF = 1050;

let ring: { cells: Float32Array; steps: number } | null = null;

/** For each pixel of the ring: where it is stored, its direction as a step around the pole, and its distance. */
const auroraRing = (): { cells: Float32Array; steps: number } => {
  if (ring) return ring;
  const steps = 720;
  const cells: number[] = [];
  for (let y = 0; y < AURORA_H; y++) {
    for (let x = 0; x < AURORA_W; x++) {
      const nx = (x / AURORA_W) * 2 - 1;
      const ny = (y / AURORA_H) * 2 - 1;
      const r = Math.hypot(nx, ny);
      if (r < 0.42 || r > 0.98) continue;
      cells.push((y * AURORA_W + x) * 4, Math.floor(((Math.atan2(ny, nx) + Math.PI) / TAU) * steps) % steps, r);
    }
  }
  return (ring = { cells: new Float32Array(cells), steps });
};

/** Quiet background life: water, floes, ships, aurora or low sun, snow. Never drawn over names. */
export class Ambient {
  private season: Season = 'summer';
  private look: Look = USUAL;
  /** On a full board the ships step back like the lanes they sail on. */
  private busy = false;
  private glints: Glint[] = [];
  private floes: Floe[] = [];
  private lanes: { path: Vec[]; ships: number; route?: string }[] = [];
  /** Named routes without ships for now, because the film has yet to open them. */
  quiet: ReadonlySet<string> = new Set();
  /** Aurora or low sun: a small picture that the page scales up under the names. */
  readonly sky = makeCanvas(AURORA_W, AURORA_H);
  /** World rectangle that the sky picture covers. */
  readonly skyBox = { x: -AURORA_HALF * 1.15, y: -AURORA_HALF * 1.05, w: AURORA_HALF * 2.3 };
  private auroraAt = -1e9;
  private auroraImage: ImageData | null = null;

  /** Re-seeds the scenery for a new season or ice edge. */
  configure(scene: Scene): void {
    const { season, globalIceExtent } = scene.state;
    this.season = season;
    this.look = scene.look;
    this.auroraAt = -1e9;
    const edge = iceRadius(globalIceExtent, season);
    this.glints = [];
    this.floes = [];
    for (let i = 0; i < 1400 && this.glints.length < 260; i++) {
      const x = (hash(i, 1) - 0.5) * 1700;
      const y = (hash(i, 2) - 0.5) * 1700;
      if (surfaceAt(x, y, edge) !== 'sea' || coastAt(x, y) < 10) continue;
      this.glints.push({ x: Math.round(x / 4) * 4, y: Math.round(y / 4) * 4, phase: hash(i, 3), w: 8 + Math.floor(hash(i, 4) * 5) * 4 });
    }
    const kinds: SpriteName[] = ['floe1', 'floe2', 'floe3'];
    for (let i = 0; i < 1600 && this.floes.length < 34; i++) {
      const a = hash(i, 11) * TAU;
      const r = edge * (0.85 + hash(i, 12) * 0.42);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (surfaceAt(x, y, edge) !== 'sea' || coastAt(x, y) < 18) continue;
      // Keep clear of the names and units in the middle of each zone.
      if (scene.board.zones.some(z => Math.abs(z.c.x - x) < 78 && Math.abs(z.c.y - y) < 74)) continue;
      const k = Math.floor(hash(i, 13) * 3);
      this.floes.push({ x, y, sprite: kinds[k], size: [27, 18, 11][k], phase: hash(i, 14) });
    }
    this.schedule(scene);
  }

  /** Who sails where. Runs with every new state, because a lane that starts to pay fills up at once. */
  schedule(scene: Scene): void {
    this.busy = scene.busy;
    this.lanes = ROUTES
      .map(r => ({ ...r, open: r.route !== undefined && routeOpenedOn(scene.state, r.route) !== undefined }))
      // The way across the pole has no traffic before it opens for good.
      .filter(r => r.open || (r.route !== 'pole' && r.zones.every(z => breakersNeeded(scene.state, z) === 0)))
      .map(r => ({ path: smoothPath(r.pts.map(([x, y]) => ({ x, y })), 10), ships: !r.open ? TRAFFIC.coast : routePays(scene.state, r.route!) ? TRAFFIC.pays : TRAFFIC.open, route: r.route }));
  }

  draw(ctx: CanvasRenderingContext2D, cam: Camera, dpr: number, now: number, still: boolean, snow = true): void {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    worldTransform(ctx, cam, dpr);
    const t = still ? 4 : now / 1000;
    this.drawWater(ctx, t);
    this.drawShips(ctx, t);
    const { towns } = this.look.water;
    const winter = this.season === 'winter';
    if (towns === 'always' || (winter && towns === 'winter')) this.drawTowns(ctx, t);
    if (winter && snow && this.look.water.snow && !still) this.drawSnow(ctx, cam, dpr, t);
    this.paintSky(still ? 4000 : now);
  }

  private paintSky(now: number): void {
    const { sky } = this.look;
    const winter = sky === 'aurora' || (sky === 'season' && this.season === 'winter');
    if (Math.abs(now - this.auroraAt) < (typeof sky === 'function' ? 60 : winter ? 110 : 1500)) return;
    this.auroraAt = now;
    if (typeof sky === 'function') sky(this.sky.getContext('2d')!, AURORA_W, AURORA_H, now / 1000);
    else if (winter) this.paintAurora(now / 1000);
    else this.paintSun(now / 1000);
  }

  private drawWater(ctx: CanvasRenderingContext2D, t: number): void {
    ctx.fillStyle = this.look.water.glint[this.season];
    this.glints.forEach(g => {
      const a = Math.sin((t * 0.16 + g.phase) * TAU);
      if (a <= 0.05) return;
      ctx.globalAlpha = a * 0.3;
      const shift = Math.floor(t * 0.7 + g.phase * 9) % 3;
      ctx.fillRect(g.x + shift * 4, g.y, g.w * (0.5 + a * 0.5), 4);
    });
    ctx.globalAlpha = 0.8;
    if (this.look.water.floes) this.floes.forEach(f => {
      const a = (t * 0.02 + f.phase) * TAU;
      drawSprite(ctx, f.sprite, undefined, f.x + Math.cos(a) * 11, f.y + Math.sin(a * 2) * 5, f.size);
    });
    ctx.globalAlpha = 1;
  }

  private drawShips(ctx: CanvasRenderingContext2D, t: number): void {
    const loud = this.busy ? 0.55 : 1;
    this.lanes.forEach(({ path, ships, route }, i) => {
      if (route && this.quiet.has(route)) return;
      for (let k = 0; k < ships; k++) {
        const raw = (t / (95 + i * 14) + k / ships + i * 0.23) % 1;
        const back = k % 2 === 1;
        const u = back ? 1 - raw : raw;
        const p = along(path, u);
        ctx.fillStyle = 'rgba(225,244,250,0.5)';
        for (let w = 1; w <= 5; w++) {
          const q = along(path, clamp(u + (back ? 1 : -1) * (0.004 + w * 0.0045), 0, 1));
          ctx.globalAlpha = (0.6 - w * 0.1) * loud * clamp(Math.min(raw, 1 - raw) * 16, 0, 1);
          ctx.fillRect(q.x - 2, q.y + 3, 4, 3);
        }
        ctx.globalAlpha = 0.95 * loud * clamp(Math.min(raw, 1 - raw) * 16, 0, 1);
        const right = Math.cos(p.angle) >= 0 !== back;
        drawSprite(ctx, 'cargo', undefined, p.x, p.y, 26, !right);
      }
    });
    ctx.globalAlpha = 1;
  }

  private drawTowns(ctx: CanvasRenderingContext2D, t: number): void {
    TOWNS.forEach(([x, y], i) => {
      const flick = 0.75 + 0.25 * Math.sin(t * 1.3 + i * 2.1);
      ctx.fillStyle = `rgba(255,196,96,${0.16 * flick})`;
      ctx.fillRect(x - 10, y - 6, 20, 12);
      ctx.fillRect(x - 6, y - 10, 12, 20);
      ctx.fillStyle = `rgba(255,220,140,${0.9 * flick})`;
      ctx.fillRect(x - 2, y - 2, 4, 4);
      if (i % 2) ctx.fillRect(x + 6, y + 2, 4, 4);
      if (i % 3) ctx.fillRect(x - 6, y + 2, 4, 4);
    });
  }

  private paintAurora(t: number): void {
    const ctx = this.sky.getContext('2d')!;
    const img = (this.auroraImage ??= ctx.createImageData(AURORA_W, AURORA_H));
    const { data } = img;
    // What depends only on the direction is worked out once per step around the ring.
    const { cells, steps } = auroraRing();
    const base = new Float32Array(steps);
    const light = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * TAU - Math.PI;
      base[i] = 0.6 + Math.sin(a * 3 + t * 0.11) * 0.05 + Math.sin(a * 7 - t * 0.17) * 0.022;
      const folds = 0.55 + 0.45 * Math.sin(a * 34 + Math.sin(a * 9 + t * 0.35) * 3 + t * 0.4);
      light[i] = folds * clamp(0.5 + 0.75 * Math.sin(a * 2 - t * 0.07 + 1.2), 0, 1) * 150;
    }
    for (let k = 0; k < cells.length; k += 3) {
      const o = cells[k];
      const i = cells[k + 1];
      const out = cells[k + 2] - base[i];
      // Sharp lower hem on the pole side, long soft curtain outwards.
      const curtain = out < 0 ? Math.max(0, 1 + out * 22) : Math.exp(-out * 9);
      const high = clamp(out * 5, 0, 1);
      data[o] = 40 + 110 * high;
      data[o + 1] = 240 - 150 * high;
      data[o + 2] = 150 + 85 * high;
      data[o + 3] = curtain * light[i];
    }
    ctx.putImageData(img, 0, 0);
  }

  private paintSun(t: number): void {
    const ctx = this.sky.getContext('2d')!;
    // The midnight sun circles the pole without setting.
    const a = -2.5 + t * 0.012;
    const x = AURORA_W * (0.5 + Math.cos(a) * 0.36);
    const y = AURORA_H * (0.5 + Math.sin(a) * 0.34);
    const g = ctx.createRadialGradient(x, y, 0, x, y, AURORA_W * 0.42);
    g.addColorStop(0, 'rgba(255,214,140,0.42)');
    g.addColorStop(0.35, 'rgba(255,186,110,0.17)');
    g.addColorStop(1, 'rgba(255,160,90,0)');
    ctx.clearRect(0, 0, AURORA_W, AURORA_H);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, AURORA_W, AURORA_H);
    // Fades out before the edge of the picture, which a tall window can show.
    ctx.globalCompositeOperation = 'destination-in';
    [[AURORA_W, 0], [0, AURORA_H]].forEach(([w, h]) => {
      const fade = ctx.createLinearGradient(0, 0, w, h);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(0.16, 'rgba(0,0,0,1)');
      fade.addColorStop(0.84, 'rgba(0,0,0,1)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, AURORA_W, AURORA_H);
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawSnow(ctx: CanvasRenderingContext2D, cam: Camera, dpr: number, t: number): void {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(clamp((cam.w * cam.h) / 13000, 20, 130));
    ctx.fillStyle = '#eaf6ff';
    for (let i = 0; i < n; i++) {
      const near = hash(i, 23);
      const x = (hash(i, 21) * cam.w * 1.1 + t * (9 + near * 16) + Math.sin(t * 0.6 + i) * 9) % (cam.w * 1.1);
      const y = (hash(i, 22) * cam.h + t * (13 + near * 26)) % cam.h;
      ctx.globalAlpha = 0.25 + near * 0.4;
      const s = near > 0.7 ? 3 : 2;
      ctx.fillRect(Math.round(x), Math.round(y), s, s);
    }
    ctx.globalAlpha = 1;
  }

  /** Warms the sprite cache so that the first frame does not stutter. */
  static prepare(): void {
    (['floe1', 'floe2', 'floe3', 'cargo'] as SpriteName[]).forEach(n => sprite(n));
  }
}
