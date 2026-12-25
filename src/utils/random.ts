/**
 * Randomness for decoration only: leader lines, particles, idle animation.
 * Nothing here may influence the rules. Rules use the seeded generator in src/game/rng.ts.
 */
export const cosmeticRandom = (min = 0, max = 1): number => min + Math.random() * (max - min);

export const cosmeticPick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];
