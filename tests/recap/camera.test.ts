import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ZONES } from '../../src/data/zones';
import { buildRecord } from '../../src/features/recap/build';
import { Film } from '../../src/features/recap/film';
import { scriptOf, lengthOf } from '../../src/features/recap/script';
import { playMatch } from '../engine/bots';
import { PLAYED_AT } from './matches';

/** A canvas that only follows where it has been moved to, and notes where every picture as large as itself lands. */
const fakeContext = (size = { w: 0, h: 0 }) => {
  /** Scale and shift: screen = drawn * k + (x, y). */
  let now = { k: 1, x: 0, y: 0 };
  const stack: (typeof now)[] = [];
  const landed: { x: number; y: number; w: number; h: number }[] = [];
  const target: Record<string, unknown> = {
    landed,
    save: () => { stack.push({ ...now }); },
    restore: () => { now = stack.pop() ?? now; },
    scale: (k: number) => { now = { ...now, k: now.k * k }; },
    translate: (x: number, y: number) => { now = { ...now, x: now.x + x * now.k, y: now.y + y * now.k }; },
    drawImage: (_image: unknown, ...at: number[]) => {
      const [x, y, w, h] = at;
      if (at.length === 4 && w === size.w && h === size.h) landed.push({ x: now.x + x * now.k, y: now.y + y * now.k, w: w * now.k, h: h * now.k });
    },
    measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  };
  return new Proxy(target, {
    get: (t, key: string) => (key in t ? t[key] : () => undefined),
    set: (t, key: string, value) => { t[key] = value; return true; },
  }) as unknown as CanvasRenderingContext2D & { landed: typeof landed };
};

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => fakeContext() }) });
});
afterAll(() => { vi.unstubAllGlobals(); });

/** Width, height and the room the buttons take at the foot, as Recap gives them. */
const SIZES = [[1440, 900], [1366, 768], [390, 844], [844, 390], [360, 640]] as const;
const FOOT = 64;

describe('the camera of the film', () => {
  for (const [w, h] of SIZES)
    it(`keeps all 26 zones inside the safe area at every moment at ${w}x${h}`, () => {
      const record = buildRecord(playMatch('usa', 4711, 'competent').session, PLAYED_AT)!;
      const beats = scriptOf(record, 'film');
      expect(beats.some(b => b.kind === 'turning')).toBe(true);
      const film = new Film(record, beats);
      film.resize(w, h, 1, FOOT);
      const safe = film.safe;
      expect(safe.x).toBeGreaterThanOrEqual(0);
      expect(safe.y + safe.h).toBeLessThanOrEqual(h - (w < h ? FOOT : 0));
      const ids = Object.keys(ZONES);
      expect(ids).toHaveLength(26);
      const ctx = fakeContext({ w, h });
      for (let time = 0; time <= lengthOf(beats); time += 0.05) {
        ctx.landed.length = 0;
        film.draw(ctx, time);
        for (const id of ids)
          for (const p of film.corners(id)) {
            expect(p.x).toBeGreaterThanOrEqual(safe.x - 0.01);
            expect(p.x).toBeLessThanOrEqual(safe.x + safe.w + 0.01);
            expect(p.y).toBeGreaterThanOrEqual(safe.y - 0.01);
            expect(p.y).toBeLessThanOrEqual(safe.y + safe.h + 0.01);
          }
        // The pictures of the board lie exactly on the canvas at every moment: never moved, never stretched.
        expect(ctx.landed.length).toBeGreaterThan(0);
        for (const at of ctx.landed) {
          expect(at.x).toBeCloseTo(0, 6);
          expect(at.y).toBeCloseTo(0, 6);
          expect(at.w).toBeCloseTo(w, 6);
          expect(at.h).toBeCloseTo(h, 6);
        }
      }
    }, 120_000);
});
