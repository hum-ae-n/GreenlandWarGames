import { clamp, easeOut, lerp, span } from './util';
import type { Vec } from './util';

/**
 * The drone shot. The board stays a flat sheet: a pose leans it back and turns it around one point of the screen, the chosen
 * hexagon. Everything here is plain arithmetic on "flat" points, which are what `Camera.toScreen` gives.
 */

const DEG = Math.PI / 180;

/** Half a circle, with the shot ending where the map has always been: north side up. */
export const SWEEP_FROM = -180 * DEG;
/** How far the sheet leans back on the way, and while the card of the place is open. */
export const TILT_FLY = 50 * DEG;
export const TILT_REST = 15 * DEG;

export const SWEEP_MS = 2100;
/** The cloud that the drone comes down through. Behind it the board is turned and its picture painted. */
export const CLOUD_IN_MS = 190;
export const CLOUD_OUT_MS = 340;
/** Somebody pressed something: this is all the time the rest of the shot still gets. */
export const SETTLE_MS = 200;

export interface Pose {
  /** Radians, clockwise on the screen. */
  yaw: number;
  /** Radians. The upper edge leans away. */
  tilt: number;
  /** The point that stays where it is. */
  x: number;
  y: number;
  /** Distance of the eye, in pixels. */
  eye: number;
}

/** The eye stands back far enough that neither a wide nor a high screen looks through a fisheye. */
export const eyeFor = (w: number, h: number): number => Math.max(h * 1.6, w * 1.05, 620);

/** Where a flat point is seen, and how much larger or smaller than flat (`k`). */
export const project = (p: Vec, { yaw, tilt, x, y, eye }: Pose): Vec & { k: number } => {
  const [dx, dy] = [p.x - x, p.y - y];
  const across = dx * Math.cos(yaw) - dy * Math.sin(yaw);
  const down = dx * Math.sin(yaw) + dy * Math.cos(yaw);
  // Behind the eye there is nothing to see. Such a point is far outside of the screen in any case.
  const k = eye / Math.max(eye * 0.08, eye - down * Math.sin(tilt));
  return { x: x + across * k, y: y + down * Math.cos(tilt) * k, k };
};

/** The flat point under a point of the screen. The other way round of `project`, exactly. */
export const unproject = (p: Vec, { yaw, tilt, x, y, eye }: Pose): Vec => {
  const [sx, sy] = [p.x - x, p.y - y];
  // Never quite up to the horizon.
  const down = (sy * eye) / Math.max(eye * 0.08, eye * Math.cos(tilt) + sy * Math.sin(tilt));
  const across = (sx * (eye - down * Math.sin(tilt))) / eye;
  return { x: x + across * Math.cos(yaw) + down * Math.sin(yaw), y: y - across * Math.sin(yaw) + down * Math.cos(yaw) };
};

/** The same pose for the browser, on an element whose origin is its upper left corner, at `corner` on the screen. */
export const poseCss = ({ yaw, tilt, x, y, eye }: Pose, corner: Vec = { x: 0, y: 0 }): string => {
  const [ox, oy] = [(x - corner.x).toFixed(3), (y - corner.y).toFixed(3)];
  return `translate(${ox}px, ${oy}px) perspective(${eye.toFixed(1)}px) rotateX(${tilt.toFixed(5)}rad) rotateZ(${yaw.toFixed(5)}rad) translate(${-ox}px, ${-oy}px)`;
};

/** Yaw and tilt at a share of the sweep. It comes out of the cloud already under way, and ends softly. */
export const sweepAt = (t: number): { yaw: number; tilt: number } => {
  const u = clamp(t, 0, 1);
  const turned = 1.5 * u - 0.5 * u * u * u;
  const lean = span(u, 0, 0.3);
  const rise = span(u, 0.5, 1);
  const soft = (v: number): number => v * v * (3 - 2 * v);
  return {
    yaw: SWEEP_FROM * (1 - turned),
    tilt: u < 0.5 ? lerp(TILT_FLY * 0.84, TILT_FLY, soft(lean)) : lerp(TILT_FLY, TILT_REST, soft(rise)),
  };
};

/** Everything of the board that the shot shows at some moment, as flat points around the pivot. */
export const reachOf = (w: number, h: number, at: Vec, eye: number): { left: number; top: number; right: number; bottom: number } => {
  const out = { left: 0, top: 0, right: w, bottom: h };
  for (let i = 0; i <= 24; i++) {
    const pose = { ...sweepAt(i / 24), x: at.x, y: at.y, eye };
    [[0, 0], [w, 0], [0, h], [w, h]].forEach(([x, y]) => {
      const p = unproject({ x, y }, pose);
      out.left = Math.min(out.left, p.x);
      out.right = Math.max(out.right, p.x);
      out.top = Math.min(out.top, p.y);
      out.bottom = Math.max(out.bottom, p.y);
    });
  }
  return out;
};

export interface ShotWishes {
  droneShot: boolean;
  reducedMotion: boolean;
  speed: string;
}

/** Whether there is a shot at all. `system` is what the device says about motion, `safe` the safe way with pictures. */
export const shotAllowed = ({ droneShot, reducedMotion, speed }: ShotWishes, system: boolean, safe: boolean): boolean =>
  droneShot && !reducedMotion && !system && speed !== 'instant' && !safe;

/**
 * off -> cloud -> sweep -> rest, and from anywhere `settle` to rest or `level` to off. While a finger is down the picture is
 * `held` as it is, so that a tap hits what the player saw.
 */
export type ShotPhase = 'off' | 'cloud' | 'sweep' | 'held' | 'settle' | 'rest' | 'level';

export class Shot {
  phase: ShotPhase = 'off';
  yaw = 0;
  tilt = 0;
  /** How thick the cloud is, 0-1. */
  cloud = 0;
  /** `level` has done its work. The one who draws says when the usual map takes over, with `drop`. */
  flat = false;
  private from = { at: 0, yaw: 0, tilt: 0, cloud: 0 };

  /** The board is seen at an angle, or about to be put back. */
  get posed(): boolean {
    return this.phase !== 'off' && this.phase !== 'cloud';
  }

  /** The shot itself is running, and a press ends it. */
  get playing(): boolean {
    return this.phase === 'cloud' || this.phase === 'sweep';
  }

  /** Something still changes by itself. */
  get moving(): boolean {
    return this.playing || this.phase === 'settle' || this.phase === 'level' || this.cloud > 0;
  }

  private turnTo(phase: ShotPhase, now: number): void {
    this.phase = phase;
    this.flat = false;
    this.from = { at: now, yaw: this.yaw, tilt: this.tilt, cloud: this.cloud };
  }

  begin(now: number): void {
    this.yaw = this.tilt = 0;
    this.turnTo('cloud', now);
  }

  /** The cloud covers everything and the picture behind it is painted. */
  uncover(now: number): void {
    if (this.phase !== 'cloud') return;
    this.cloud = 1;
    Object.assign(this, sweepAt(0));
    this.turnTo('sweep', now);
  }

  hold(now: number): void {
    if (this.phase === 'cloud') this.level(now);
    else if (this.phase === 'sweep' || this.phase === 'settle') this.turnTo('held', now);
  }

  /** The finger is up again, and nothing else has been decided. */
  release(now: number): void {
    if (this.phase === 'held') this.turnTo('settle', now);
  }

  /** To the end of the shot at once. */
  settle(now: number): void {
    if (this.phase === 'cloud') this.level(now);
    else if (this.phase === 'sweep' || this.phase === 'held') this.turnTo('settle', now);
  }

  /** Back to the flat map. */
  level(now: number): void {
    if (this.phase === 'cloud') {
      // The board has not moved yet: only the cloud has to go.
      this.yaw = this.tilt = 0;
      this.turnTo('off', now);
    } else if (this.posed && this.phase !== 'level') this.turnTo('level', now);
  }

  drop(): void {
    this.yaw = this.tilt = this.cloud = 0;
    this.turnTo('off', 0);
  }

  update(now: number): void {
    const { from } = this;
    const gone = now - from.at;
    if (this.phase === 'cloud') {
      this.cloud = lerp(from.cloud, 1, span(gone, 0, CLOUD_IN_MS));
      return;
    }
    if (this.phase === 'sweep') {
      Object.assign(this, sweepAt(gone / SWEEP_MS));
      this.cloud = 1 - easeOut(span(gone, 0, CLOUD_OUT_MS));
      if (gone >= SWEEP_MS) this.turnTo('rest', now);
      return;
    }
    this.cloud = from.cloud * (1 - span(gone, 0, SETTLE_MS * 0.6));
    if (this.phase !== 'settle' && this.phase !== 'level') return;
    const u = span(gone, 0, SETTLE_MS);
    const e = easeOut(u);
    this.yaw = from.yaw * (1 - e);
    this.tilt = lerp(from.tilt, this.phase === 'settle' ? TILT_REST : 0, e);
    if (u < 1) return;
    if (this.phase === 'settle') this.turnTo('rest', now);
    else this.flat = true;
  }
}
