import type { GameState } from '../types/game';

/** Seeded randomness for rules. The position lives in GameState, so a save restores it. */
export interface RngState {
  seed: number;
  cursor: number;
  nextId: number;
}

declare module '../types/game' {
  interface GameState {
    rng?: RngState;
  }
}

/** Pick a fresh seed for a new match. The only non-deterministic call in src/game. */
export const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];

/** Accepts a number or any text ("polar-42") and returns a 32-bit seed. */
export const parseSeed = (text: string): number => {
  const t = text.trim();
  if (/^\d+$/.test(t)) return Number(t) >>> 0;
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
};

export const seedRng = (state: GameState, seed: number): void => {
  state.rng = { seed: seed >>> 0, cursor: seed >>> 0, nextId: 1 };
};

const rngOf = (state: GameState): RngState => {
  if (!state.rng) seedRng(state, 1);
  return state.rng!;
};

/** Uniform in [0, 1). Advances the stored position. */
export const random = (state: GameState): number => {
  const rng = rngOf(state);
  rng.cursor = (rng.cursor + 0x6d2b79f5) >>> 0;
  let t = rng.cursor;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Integer from min to max, both included. */
export const randomInt = (state: GameState, min: number, max: number): number =>
  min + Math.floor(random(state) * (max - min + 1));

export const chance = (state: GameState, percent: number): boolean => random(state) * 100 < percent;

export const pick = <T>(state: GameState, items: readonly T[]): T =>
  items[Math.floor(random(state) * items.length)];

/** Deterministic unique id. Replaces every Date.now() id. */
export const nextId = (state: GameState, prefix: string): string => `${prefix}_${rngOf(state).nextId++}`;
