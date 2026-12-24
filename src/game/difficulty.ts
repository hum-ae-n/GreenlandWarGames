// The three levels: what they change, and how hard each power is to play.
// The title screen loads this file, so it may import nothing but types.
import type { FactionId, GameState } from '../types/game';

export type DifficultyId = 'observer' | 'diplomat' | 'commander';

export interface DifficultyInfo {
  id: DifficultyId;
  name: string;
  /** One plain sentence that states every bonus or penalty. Nothing may be hidden. */
  summary: string;
}

export interface ChallengeRating {
  /** 1 easiest, 4 hardest. From simulated matches. */
  stars: 1 | 2 | 3 | 4;
  /** Why, in at most 12 words. */
  why: string;
}

declare module '../types/game' {
  interface GameState {
    /** Missing in matches saved before round 3. Read it with difficultyOf. */
    difficulty?: DifficultyId;
    /** A first match with the guided start. */
    guided?: boolean;
  }
}

export const DEFAULT_DIFFICULTY: DifficultyId = 'diplomat';

/** How well rivals choose. */
export interface Planning {
  /** Chance, in percent, that a rival takes some reasonable order instead of the best one. */
  slip: number;
  /** Random points added to every idea. The more, the further the choice strays from the best. */
  noise: number;
  /** Weighs what an order opens or prevents on the turn after, and works against whoever leads. */
  looksAhead: boolean;
}

interface Level extends DifficultyInfo {
  planning: Planning;
  /** Share of the full size of what a crisis or a bad event takes. */
  severity: number;
  /** Extra economy and influence at the start, for the player or for each rival great power. */
  gift: { to: 'player' | 'rivals'; economy: number; influence: number } | null;
}

/** Change a number here and its sentence with it. tests/rivals/difficulty.test.ts compares the two. */
const LEVELS: Record<DifficultyId, Level> = {
  observer: {
    id: 'observer', name: 'Observer',
    summary: 'You start with 60 extra economy and 40 extra influence, rivals often miss their best move, and crises and disasters cost you 25% less.',
    planning: { slip: 40, noise: 28, looksAhead: false },
    severity: 0.75,
    gift: { to: 'player', economy: 60, influence: 40 },
  },
  diplomat: {
    id: 'diplomat', name: 'Diplomat',
    summary: 'Nobody gets a bonus: rivals play by your rules and sometimes miss their best move, and crises and disasters cost you their normal price.',
    planning: { slip: 14, noise: 18, looksAhead: false },
    severity: 1,
    gift: null,
  },
  commander: {
    id: 'commander', name: 'Commander',
    summary: 'Each rival great power starts with 90 extra economy and 60 extra influence, seldom misses its best move, plans a turn further ahead and works against whoever leads, and crises and disasters cost you 25% more.',
    planning: { slip: 0, noise: 5, looksAhead: true },
    severity: 1.25,
    gift: { to: 'rivals', economy: 90, influence: 60 },
  },
};

export const DIFFICULTIES: readonly DifficultyInfo[] =
  Object.values(LEVELS).map(({ id, name, summary }) => ({ id, name, summary }));

/** From 200 simulated matches per power against rivals of the default level, played by the competent bot of tests/engine/bots.ts. */
export const CHALLENGE: Partial<Record<FactionId, ChallengeRating>> = {
  russia: { stars: 1, why: 'Seven zones from the start, but rivals keep campaigning in them.' },
  usa: { stars: 2, why: 'Three zones and strong friends, but tension rises fast.' },
  china: { stars: 3, why: 'No zones to start with, but cheap loans bring influence.' },
  eu: { stars: 4, why: 'No zones and no ground forces. You must win people over.' },
};

const GREAT_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

export const difficultyOf = (state: GameState): DifficultyId => state.difficulty ?? DEFAULT_DIFFICULTY;

export const planningOf = (state: GameState): Planning => LEVELS[difficultyOf(state)].planning;

/** Multiplies the size of what a crisis or a bad event takes. */
export const eventSeverity = (state: GameState): number => LEVELS[difficultyOf(state)].severity;

/** Changes starting resources. Called once, by createSession. */
export const applyDifficulty = (state: GameState, id: DifficultyId): void => {
  state.difficulty = id;
  const { gift } = LEVELS[id];
  if (!gift) return;
  const lucky = GREAT_POWERS.filter(f => (f === state.playerFaction) === (gift.to === 'player'));
  lucky.forEach(f => {
    const res = state.factions[f].resources;
    res.economicOutput += gift.economy;
    res.influencePoints += gift.influence;
  });
};
