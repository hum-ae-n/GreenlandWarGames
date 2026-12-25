import { describe, expect, it } from 'vitest';
import {
  BURSTS, countAt, countDuration, makeParticles, MAX_TICKS, SHAKES, shakeOffsets, ticksBy,
} from '../../src/features/juice/logic';

describe('counting', () => {
  it('takes 400 to 700 ms, less for small changes', () => {
    expect(countDuration(1)).toBeGreaterThanOrEqual(400);
    expect(countDuration(1)).toBeLessThan(countDuration(30));
    expect(countDuration(-1000)).toBe(700);
  });

  it('is immediate with reduced motion', () => {
    expect(countDuration(50, true)).toBe(0);
    expect(countAt(10, 57, 0, countDuration(47, true))).toBe(57);
  });

  it('starts at the old value and ends on the exact new one', () => {
    expect(countAt(10, 57, 0, 500)).toBe(10);
    expect(countAt(10, 57, 500, 500)).toBe(57);
    expect(countAt(10, 57, 9000, 500)).toBe(57);
    expect(countAt(0, 12.345, 500, 500)).toBe(12.345);
    expect(countAt(5, -5, 500, 500)).toBe(-5);
    expect(countAt(5, 9, 0, 0)).toBe(9);
  });

  it('moves one way, in whole numbers', () => {
    const seen = Array.from({ length: 21 }, (_, i) => countAt(100, 40, i * 25, 500));
    expect(seen.every(Number.isInteger)).toBe(true);
    expect([...seen].sort((a, b) => b - a)).toEqual(seen);
  });

  it('carries on from the number on screen when interrupted', () => {
    const onScreen = countAt(0, 100, 200, 500);
    expect(onScreen).toBeGreaterThan(0);
    expect(countAt(onScreen, 20, 0, 500)).toBe(onScreen);
    expect(countAt(onScreen, 20, 500, 500)).toBe(20);
  });

  it('ticks at most eight times, once per step', () => {
    expect(ticksBy(0, 500, 500)).toBe(MAX_TICKS);
    expect(ticksBy(0, 500, 0)).toBe(0);
    expect(ticksBy(10, 7, 7)).toBe(3);
    expect(ticksBy(4, 4, 4)).toBe(0);
  });
});

describe('bursts and shake', () => {
  it('scales particles with size and finishes within 1.2 s', () => {
    expect([BURSTS.small.count, BURSTS.medium.count, BURSTS.large.count]).toEqual([12, 30, 80]);
    for (const size of ['small', 'medium', 'large'] as const) {
      const particles = makeParticles(size, () => 0.999);
      expect(particles).toHaveLength(BURSTS[size].count);
      expect(Math.max(...particles.map(p => p.life))).toBeLessThan(1200);
    }
  });

  it('stays within its limit and ends at rest', () => {
    expect(SHAKES).toEqual({ light: { px: 3, ms: 180 }, heavy: { px: 8, ms: 380 } });
    for (const strength of ['light', 'heavy'] as const) {
      const offsets = shakeOffsets(strength);
      expect(Math.max(...offsets.map(([x, y]) => Math.hypot(x, y)))).toBeLessThanOrEqual(SHAKES[strength].px);
      expect(offsets.at(-1)).toEqual([0, 0]);
    }
  });
});
