import { getSettings } from '../settings/settingsStore';
import { easeOut, hash, rgba, TAU } from './util';
import type { Vec } from './util';

export interface FxEnv {
  /** World units per screen pixel. */
  px: number;
  /** Real milliseconds since the effect began. Use it for pulses, so that a faster film never makes them blink. */
  ms: number;
  /** Motion is reduced: draw a calm, motionless picture. */
  still: boolean;
  /** Asks to show a bright flash. At most three a second are granted across the whole map. */
  flash(key: string): boolean;
  shake(px: number): void;
  /** Switches to screen pixels for the rest of the drawing and returns the size of the map in them. */
  screen(): { w: number; h: number };
}

export const ring = (
  ctx: CanvasRenderingContext2D, c: Vec, r: number, color: string, alpha: number, width: number,
): void => {
  if (alpha <= 0 || r <= 0) return;
  ctx.strokeStyle = rgba(color, alpha);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, TAU);
  ctx.stroke();
};

/** Square pixel sparks flying out from a point. */
export const sparks = (
  ctx: CanvasRenderingContext2D, c: Vec, t: number, seed: number, n: number, reach: number, colors: string[], drop = 0,
): void => {
  if (t <= 0 || t >= 1) return;
  for (let i = 0; i < n; i++) {
    const a = hash(seed, i) * TAU;
    const d = easeOut(t) * reach * (0.35 + hash(seed + 1, i) * 0.65);
    const s = Math.max(1, (1 - t) * (4 + hash(seed + 2, i) * 6));
    ctx.fillStyle = colors[i % colors.length];
    ctx.globalAlpha = 1 - t * t;
    ctx.fillRect(c.x + Math.cos(a) * d - s / 2, c.y + Math.sin(a) * d + drop * t * t - s / 2, s, s);
  }
  ctx.globalAlpha = 1;
};

const FLASH_GAP_MS = 350;

/** Grants bright flashes one at a time and never more than three a second, whatever the film speed. */
export class FlashLimit {
  private began = new Map<string, number>();
  private last = -1e9;

  /** `now` is real time. True while the flash asked for under this key may be bright. */
  ask(key: string, now: number): boolean {
    const s = getSettings();
    if (!s.flashes || s.reducedMotion) return false;
    const began = this.began.get(key);
    if (began !== undefined) return now - began < FLASH_GAP_MS;
    if (now - this.last < FLASH_GAP_MS) return false;
    this.last = now;
    this.began.set(key, now);
    return true;
  }

  clear(): void {
    this.began.clear();
  }
}
