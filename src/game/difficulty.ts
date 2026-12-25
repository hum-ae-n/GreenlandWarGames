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
  /** Tells the world what it wants to win by, which makes that goal easier for it. See AMBITIONS in rules.ts. */
  declares: boolean;
  /** Multiplies how often it is ready to plan an attack on the player. */
  boldness: number;
}

interface Level extends DifficultyInfo {
  planning: Planning;
  /** Share of the full size of what a crisis or a bad event takes. */
  severity: number;
  /** Every so many turns each rival great power has one more action. */
  extraAction?: number;
  /** Extra economy and influence at the start, for the player or for each rival great power. */
  gift: { to: 'player' | 'rivals'; economy: number; influence: number } | null;
}

/** Change a number here and its sentence with it. tests/rivals/difficulty.test.ts compares the two. */
const LEVELS: Record<DifficultyId, Level> = {
  observer: {
    id: 'observer', name: 'Observer',
    summary: 'You start with 40 extra economy and 90 extra influence, rivals often miss their best move and never declare an ambition, and crises and disasters cost you 25% less.',
    planning: { slip: 40, noise: 28, looksAhead: false, declares: false, boldness: 1 },
    severity: 0.75,
    gift: { to: 'player', economy: 40, influence: 90 },
  },
  diplomat: {
    id: 'diplomat', name: 'Diplomat',
    summary: 'Nobody gets a bonus: rivals play by your rules and sometimes miss their best move, and crises and disasters cost you their normal price.',
    planning: { slip: 14, noise: 18, looksAhead: false, declares: true, boldness: 1 },
    severity: 1,
    gift: null,
  },
  commander: {
    id: 'commander', name: 'Commander',
    summary: 'Each rival great power starts with 110 extra economy and 80 extra influence, has a fourth action every 3 turns, seldom misses its best move, plans a turn further ahead, works against whoever leads and attacks you more often, and crises and disasters cost you 25% more.',
    planning: { slip: 0, noise: 5, looksAhead: true, declares: true, boldness: 1.5 },
    severity: 1.25,
    extraAction: 3,
    gift: { to: 'rivals', economy: 110, influence: 80 },
  },
};

export const DIFFICULTIES: readonly DifficultyInfo[] =
  Object.values(LEVELS).map(({ id, name, summary }) => ({ id, name, summary }));

/** From 200 simulated matches per power against rivals of the default level, played by the competent bot of tests/engine/bots.ts. */
export const CHALLENGE: Partial<Record<FactionId, ChallengeRating>> = {
  russia: { stars: 1, why: 'Seven zones from the start, and each has discovered the ballot box.' },
  china: { stars: 2, why: 'No zones to start with, but everybody already owes you money.' },
  usa: { stars: 3, why: 'Three zones, strong friends, and a tone that is testing them.' },
  eu: { stars: 4, why: 'No zones, no ground forces, and 24 languages to apologise in.' },
};

const GREAT_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

export const difficultyOf = (state: GameState): DifficultyId => state.difficulty ?? DEFAULT_DIFFICULTY;

export const planningOf = (state: GameState): Planning => LEVELS[difficultyOf(state)].planning;

/** Multiplies the size of what a crisis or a bad event takes. */
export const eventSeverity = (state: GameState): number => LEVELS[difficultyOf(state)].severity;

/** One on the turns on which the level gives this rival another action, otherwise none. */
export const extraActionOf = (state: GameState, faction: FactionId): 0 | 1 => {
  const { extraAction } = LEVELS[difficultyOf(state)];
  return extraAction && state.turn % extraAction === 0 && faction !== state.playerFaction && GREAT_POWERS.includes(faction) ? 1 : 0;
};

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
