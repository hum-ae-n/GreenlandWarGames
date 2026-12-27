// A seed for a new match whose crises are not those of the last ones. The rules know nothing of it: a seed always brings the same match.
import { crisesAhead, crisesHad } from '../game/drama';
import { newSeed } from '../game/rng';
import type { GameState } from '../types/game';

const KEY = 'arctic_dominion_crises';
/** About three matches. */
const REMEMBERED = 16;
const TRIES = 80;

const told = (): string[] => {
  try {
    const found: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(found) ? found.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
};

/** Notes the crises this match has had, the latest last. Called after every turn. */
export const noteCrises = (game: GameState): void => {
  const had = crisesHad(game);
  const before = told();
  if (had.every(id => before.includes(id))) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([...before.filter(id => !had.includes(id)), ...had].slice(-REMEMBERED)));
  } catch {
    // Storage can be blocked. Then a crisis may come back sooner.
  }
};

/** Of a handful of random seeds, the one whose first crises the player has seen least of lately. */
export const freshSeed = (recent: readonly string[] = told(), draw: () => number = newSeed): number => {
  // What lies on top is the most likely to come.
  const stale = (seed: number): number => crisesAhead(seed).reduce((sum, id, i, all) => sum + (recent.includes(id) ? all.length - i : 0), 0);
  let best = draw();
  let least = stale(best);
  for (let i = 1; i < TRIES && least > 0; i++) {
    const seed = draw();
    const n = stale(seed);
    if (n < least) [best, least] = [seed, n];
  }
  return best;
};
