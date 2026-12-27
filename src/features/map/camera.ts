import { HEX, WORLD_X, WORLD_Y } from './geometry';
import { clamp, easeInOut, lerp } from './util';
import type { Vec } from './util';

/** Half size of the board plus a margin, in world units. */
const FIT_X = 5.75 * HEX;
const FIT_Y = 5.45 * HEX;

export interface View {
  x: number;
  y: number;
  /** Screen pixels per world unit. */
  z: number;
}

/** What the controls take from each edge of the map, in screen pixels. The board keeps clear of it. */
export interface Pads {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_PADS: Pads = { top: 0, right: 0, bottom: 0, left: 0 };

/** The controls may not shrink the board to less than this share of the size it would have without them. */
const KEPT = 0.8;

/** Both margins at once: what the controls take, and what lies on the map besides. */
export const joined = (a: Pads, b: Pads): Pads =>
  ({ top: a.top + b.top, right: a.right + b.right, bottom: a.bottom + b.bottom, left: a.left + b.left });

const zoomFor = (w: number, h: number): number => Math.max(0.12, Math.min(w / (FIT_X * 2), h / (FIT_Y * 2)));

/** The margins that the map can afford: those of one axis give way together when there is not room for all of them. */
export const affordable = (w: number, h: number, want: Pads): Pads => {
  const least = zoomFor(w, h) * KEPT;
  const share = (size: number, board: number, a: number, b: number): number =>
    a + b > 0 ? Math.min(1, Math.max(0, size - board * 2 * least) / (a + b)) : 0;
  const x = share(w, FIT_X, want.left, want.right);
  const y = share(h, FIT_Y, want.top, want.bottom);
  return { top: want.top * y, right: want.right * x, bottom: want.bottom * y, left: want.left * x };
};

/** A view to come back to. The zoom is a share of the one that fits the map, which changes with its size. */
export interface Kept {
  x: number;
  y: number;
  share: number;
  fitted: boolean;
}

/** A zone and the whole ring around it, in world units: five half widths and three heights, with a finger of air. */
const NEAR_W = 510;
const NEAR_H = 535;
/** A visited zone is never smaller than this, however little room there is, and never larger than it has to be. */
const NEAR_LEAST = 0.55;
const NEAR_MOST = 1.15;

interface Tween {
  from: View;
  to: View;
  start: number;
  ms: number;
  done: () => void;
}

export class Camera implements View {
  x = 0;
  y = 0;
  z = 0.6;
  w = 1;
  h = 1;
  private pads: Pads = NO_PADS;
  /** What an open card takes of the map on top of the controls. It covers the map and does not make it smaller. */
  room: Pads = NO_PADS;
  private tween: Tween | null = null;
  private zoomTo: { z: number; px: number; py: number } | null = null;
  private vx = 0;
  private vy = 0;
  private fitted = true;

  get fitZoom(): number {
    const { top, right, bottom, left } = this.pads;
    return zoomFor(this.w - left - right, this.h - top - bottom);
  }

  /** The view that puts a point in the middle of what the controls leave free. */
  aim(p: Vec, z: number, { top, right, bottom, left }: Pads = this.pads): View {
    return { x: p.x - (left - right) / 2 / z, y: p.y - (top - bottom) / 2 / z, z };
  }

  /** The whole map, clear of the controls and of an open card. */
  get home(): View {
    if (this.room === NO_PADS) return this.aim({ x: 0, y: 0 }, this.fitZoom);
    const pads = affordable(this.w, this.h, joined(this.pads, this.room));
    return this.aim({ x: 0, y: 0 }, zoomFor(this.w - pads.left - pads.right, this.h - pads.top - pads.bottom), pads);
  }

  /**
   * A zone from close by, in the middle of what is free. `free` is what the controls and the card take, as it is and not as the
   * whole board can afford it. Never zooms out to get there.
   */
  near(p: Vec, taken: Pads, from = this.z): View {
    const free = { w: this.w - taken.left - taken.right, h: this.h - taken.top - taken.bottom };
    return this.aim(p, Math.max(from, clamp(Math.min(free.w / NEAR_W, free.h / NEAR_H), NEAR_LEAST, NEAR_MOST)), taken);
  }

  /** How the map is seen now, for later. */
  keep(): Kept {
    return { x: this.x, y: this.y, share: this.z / this.fitZoom, fitted: this.fitted };
  }

  /** What was kept, in the size the map has now. */
  kept({ x, y, share, fitted }: Kept): View {
    return fitted ? this.home : { x, y, z: share * this.fitZoom };
  }

  /** A glide is under way. */
  get gliding(): boolean {
    return this.tween !== null;
  }

  /** True while the view is still moving by itself. */
  get busy(): boolean {
    return this.tween !== null || this.zoomTo !== null || Math.abs(this.vx) + Math.abs(this.vy) > 0.02;
  }

  /** The whole map is in view, as at the start. */
  get isFitted(): boolean {
    return this.fitted;
  }

  get minZoom(): number {
    // Never so far out that the edge of the drawn world comes into view.
    const card = this.room === NO_PADS ? Infinity : this.home.z;
    return Math.min(card, this.fitZoom, Math.max(this.fitZoom * 0.9, this.w / 2 / WORLD_X, this.h / 2 / WORLD_Y));
  }

  get maxZoom(): number {
    return Math.max(2.6, this.fitZoom * 3);
  }

  /**
   * `anchor` keeps what is shown where it is on the screen, counted from the upper left corner, at the same size. For a map
   * that gives room to a sheet and takes it back: the picture is cut off or uncovered, and nothing jumps.
   */
  resize(w: number, h: number, pads: Pads = NO_PADS, anchor = false): void {
    const wasFit = this.fitted;
    const old = this.fitZoom;
    const [dx, dy] = [(w - this.w) / 2 / this.z, (h - this.h) / 2 / this.z];
    this.w = w;
    this.h = h;
    this.pads = pads;
    if (anchor) {
      this.set({ x: this.x + dx, y: this.y + dy, z: this.z });
      return;
    }
    // A glide that is under way keeps its framing in the new size.
    const ratio = this.fitZoom / old;
    if (this.tween) {
      this.tween.from.z *= ratio;
      this.tween.to.z *= ratio;
    }
    if (wasFit) this.set(this.home);
    else this.set({ x: this.x, y: this.y, z: this.z * ratio });
    this.fitted = wasFit;
  }

  toScreen(p: Vec): Vec {
    return { x: (p.x - this.x) * this.z + this.w / 2, y: (p.y - this.y) * this.z + this.h / 2 };
  }

  toWorld(p: Vec): Vec {
    return { x: (p.x - this.w / 2) / this.z + this.x, y: (p.y - this.h / 2) / this.z + this.y };
  }

  private bound(v: View): View {
    const z = clamp(v.z, this.minZoom, this.maxZoom);
    // The middle of the screen stays over the board, and the view never leaves the drawn world.
    // Making room for the controls always goes, even where that shows a finger of what lies beyond the drawn world.
    // A zone at the rim has to come out from under a card, so the card's room counts too. And whoever is further out already,
    // because the card has just been closed, is not pulled in by the next touch.
    const { top, right, bottom, left } = joined(this.pads, this.room);
    const [sx, sy] = [Math.abs(left - right) / 2 / z, Math.abs(top - bottom) / 2 / z];
    const card = this.room === NO_PADS ? 0 : 1;
    const mx = Math.max(sx, Math.min(Math.max(FIT_X + sx * card, Math.abs(this.x)), Math.max(0, WORLD_X - this.w / 2 / z)));
    const my = Math.max(sy, Math.min(Math.max(FIT_Y + sy * card, Math.abs(this.y)), Math.max(0, WORLD_Y - this.h / 2 / z)));
    return { x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my), z };
  }

  set(v: View): void {
    const b = this.bound(v);
    this.x = b.x;
    this.y = b.y;
    this.z = b.z;
    const home = this.home;
    this.fitted = Math.abs(b.z / home.z - 1) < 0.01 && Math.abs(b.x - home.x) < 2 && Math.abs(b.y - home.y) < 2;
  }

  /** Glides to a view. The promise resolves on arrival or when something else takes over. */
  glide(to: View, ms: number, now: number): Promise<void> {
    this.stop();
    const target = this.bound(to);
    if (ms <= 0) {
      this.set(target);
      return Promise.resolve();
    }
    return new Promise(done => {
      this.tween = { from: { x: this.x, y: this.y, z: this.z }, to: target, start: now, ms, done };
    });
  }

  /**
   * Another end for the glide that is under way, without a jump: it leaves from where it would have had to start to be here now.
   * False when there is none, or when it is too far along for that.
   */
  steer(to: View, now: number): boolean {
    const t = this.tween;
    if (!t) return false;
    const e = easeInOut(clamp((now - t.start) / t.ms, 0, 1));
    if (e > 0.8) return false;
    const target = this.bound(to);
    const back = (here: number, end: number): number => (here - end * e) / (1 - e);
    t.from = { x: back(this.x, target.x), y: back(this.y, target.y), z: target.z * Math.pow(this.z / target.z, 1 / (1 - e)) };
    t.to = target;
    return true;
  }

  /** Ends all movement where it is. */
  stop(): void {
    const t = this.tween;
    this.tween = null;
    this.zoomTo = null;
    this.vx = 0;
    this.vy = 0;
    t?.done();
  }

  /** Jumps to the end of a running glide. */
  finish(): void {
    if (this.tween) this.set(this.tween.to);
    this.stop();
  }

  panBy(dx: number, dy: number): void {
    this.set({ x: this.x - dx / this.z, y: this.y - dy / this.z, z: this.z });
  }

  fling(vx: number, vy: number): void {
    this.vx = clamp(vx, -3, 3);
    this.vy = clamp(vy, -3, 3);
  }

  zoomAt(factor: number, px: number, py: number): void {
    const w = this.toWorld({ x: px, y: py });
    const z = clamp(this.z * factor, this.minZoom, this.maxZoom);
    this.set({ x: w.x - (px - this.w / 2) / z, y: w.y - (py - this.h / 2) / z, z });
  }

  /** Eased zoom around a screen point; repeated calls add up. */
  smoothZoom(factor: number, px: number, py: number): void {
    if (this.tween) this.stop();
    const base = this.zoomTo?.z ?? this.z;
    this.vx = this.vy = 0;
    this.zoomTo = { z: clamp(base * factor, this.minZoom, this.maxZoom), px, py };
  }

  /** Advances movement. Returns true when the view changed. */
  update(now: number, dt: number): boolean {
    if (this.tween) {
      const t = this.tween;
      const k = clamp((now - t.start) / t.ms, 0, 1);
      const e = easeInOut(k);
      const z = t.from.z * Math.pow(t.to.z / t.from.z, e);
      this.set({ x: lerp(t.from.x, t.to.x, e), y: lerp(t.from.y, t.to.y, e), z });
      if (k >= 1) this.stop();
      return true;
    }
    if (this.zoomTo) {
      const { z, px, py } = this.zoomTo;
      const step = Math.pow(z / this.z, 1 - Math.pow(0.0004, dt / 400));
      this.zoomAt(step, px, py);
      if (Math.abs(z / this.z - 1) < 0.002) this.zoomTo = null;
      return true;
    }
    if (Math.abs(this.vx) + Math.abs(this.vy) > 0.02) {
      this.panBy(this.vx * dt, this.vy * dt);
      const drag = Math.pow(0.004, dt / 1000);
      this.vx *= drag;
      this.vy *= drag;
      return true;
    }
    return false;
  }
}

/**
 * A look at one zone: where the camera came from, and whether it still goes back there. As soon as the player moves the map
 * the camera is theirs, and closing the zone leaves it alone.
 */
export class Visit {
  zoneId: string | null = null;
  /** The camera is still where the visit put it, or on its way. */
  held = false;
  private back: Kept | null = null;

  constructor(private camera: Pick<Camera, 'keep'>) {}

  /** From one zone to the next the first view is kept. `from` is where a journey began that led here. */
  open(zoneId: string, from?: Kept | null): void {
    if (!this.held || !this.zoneId) this.back = from ?? this.camera.keep();
    this.zoneId = zoneId;
    this.held = true;
  }

  /** The player has panned, zoomed or pressed a button of the map. */
  took(): void {
    this.held = false;
  }

  /** The view to go back to from now on, as after a film. */
  returnTo(view: Kept): void {
    this.back = view;
    this.held = this.zoneId !== null;
  }

  /** Ends it. The view to go back to, or null when the camera stays where it is. */
  close(): Kept | null {
    const back = this.zoneId && this.held ? this.back : null;
    this.zoneId = null;
    this.held = false;
    this.back = null;
    return back;
  }
}
