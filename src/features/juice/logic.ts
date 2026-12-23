// The numbers behind the juice pieces. No DOM, no React: tests run these directly.

export const easeOut = (t: number): number => 1 - (1 - t) ** 3;

/** 400 ms for a change of one, up to 700 ms for big ones. No time at all with reduced motion. */
export const countDuration = (delta: number, still = false): number =>
  still ? 0 : Math.round(400 + 300 * Math.min(1, Math.abs(delta) / 60));

const decimals = (n: number): number => (Number.isInteger(n) ? 0 : Math.min(2, String(n).split('.')[1]?.length ?? 2));

/** The number on screen `elapsed` ms into a count. From `duration` on it is exactly `to`. */
export const countAt = (from: number, to: number, elapsed: number, duration: number): number => {
  if (elapsed >= duration) return to;
  const raw = from + (to - from) * easeOut(Math.max(0, elapsed) / duration);
  const unit = 10 ** Math.max(decimals(from), decimals(to));
  return Math.round(raw * unit) / unit;
};

export const MAX_TICKS = 8;

/** How many ticks should have sounded by now: one per whole step, at most eight in a count. */
export const ticksBy = (from: number, to: number, shown: number): number => {
  const total = Math.abs(to - from);
  if (!total) return 0;
  const steps = Math.min(MAX_TICKS, Math.ceil(total));
  return Math.floor((Math.abs(shown - from) / total) * steps + 1e-9);
};

export type BurstSize = 'small' | 'medium' | 'large';

export const BURSTS: Record<BurstSize, { count: number; radius: number; life: number }> = {
  small: { count: 12, radius: 40, life: 600 },
  medium: { count: 30, radius: 80, life: 850 },
  large: { count: 80, radius: 160, life: 1100 },
};

export interface Particle {
  /** Where it ends up, from the centre, before gravity. */
  dx: number;
  dy: number;
  side: number;
  life: number;
  shade: number;
}

export const makeParticles = (size: BurstSize, random: () => number = Math.random): Particle[] => {
  const { count, radius, life } = BURSTS[size];
  return Array.from({ length: count }, (_, i) => {
    // Evenly round the circle with some jitter, so a small burst has no gaps.
    const angle = ((i + random() * 0.8) / count) * Math.PI * 2;
    const reach = radius * (0.35 + random() * 0.5);
    return {
      dx: Math.cos(angle) * reach,
      dy: Math.sin(angle) * reach,
      side: 3 + Math.floor(random() * (size === 'large' ? 4 : 3)),
      life: life * (0.65 + random() * 0.35),
      shade: Math.floor(random() * 3),
    };
  });
};

export type ShakeStrength = 'light' | 'heavy';

export const SHAKES: Record<ShakeStrength, { px: number; ms: number }> = {
  light: { px: 3, ms: 180 },
  heavy: { px: 8, ms: 380 },
};

/** Offsets that jitter and die down, never further than the limit, ending at rest. */
export const shakeOffsets = (strength: ShakeStrength): [number, number][] => {
  const { px } = SHAKES[strength];
  const steps = strength === 'heavy' ? 10 : 6;
  return Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    if (i === 0 || i === steps) return [0, 0];
    const reach = px * (1 - (i - 1) / steps);
    const angle = i * 2.4;
    return [Math.trunc(Math.cos(angle) * reach * 10) / 10, Math.trunc(Math.sin(angle) * reach * 10) / 10];
  });
};
