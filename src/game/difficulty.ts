// The three levels: what they change, and how hard each power is to play.
// The title screen loads this file, so it may import nothing but types.
import type { FactionId, GameState } from '../types/game';

export type DifficultyId = 'observer' | 'diplomat' | 'commander';

export interface DifficultyInfo {
  id: DifficultyId;
  name: string;
  /** For the row of buttons on the new-game screen, at most 7 words. The rules themselves are in `points`. */
  line: string;
  /** One plain sentence that states every bonus or penalty. Nothing may be hidden. */
  summary: string;
  /** The same rules one by one, 3 to 9 short sentences, each with its number. */
  points: readonly string[];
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
  /** Multiplies what the player pays for running a zone beyond the free ones. 1 if missing. */
  upkeep?: number;
  /** Turns that the player's countdown to an early win takes longer. 0 if missing. */
  longerClock?: number;
  /** Every so many turns each rival great power has one more action. */
  extraAction?: number;
  /** Extra economy and influence at the start, for the player or for each rival great power. */
  gift: { to: 'player' | 'rivals'; economy: number; influence: number } | null;
}

/** Change a number here and its sentence with it. tests/rivals/difficulty.test.ts compares the two. */
const LEVELS: Record<DifficultyId, Level> = {
  observer: {
    id: 'observer', name: 'Observer', line: 'Rivals blunder. You start rich.',
    summary: 'You start with 40 extra economy and 60 extra influence, rivals often miss their best move and never declare an ambition, and crises and disasters cost you 25% less.',
    points: [
      'You start with 40 extra economy.',
      'You start with 60 extra influence, and nobody asks where it came from.',
      'Rivals miss their best move on about 40 orders in 100.',
      'They never declare an ambition. They have been told it looks pushy.',
      'Crises and disasters cost you 25% less.',
    ],
    planning: { slip: 40, noise: 28, looksAhead: false, declares: false, boldness: 1 },
    severity: 0.75,
    gift: { to: 'player', economy: 40, influence: 60 },
  },
  diplomat: {
    id: 'diplomat', name: 'Diplomat', line: 'No bonuses. No apologies.',
    summary: 'Nobody gets a bonus: rivals play by your rules and sometimes miss their best move, and crises and disasters cost you their normal price.',
    points: [
      'Nobody gets a bonus, and nobody gets an apology.',
      'Rivals play by your rules.',
      'They miss their best move on about 9 orders in 100, usually with great confidence.',
      'From turn 7 they may declare an ambition.',
      'Crises and disasters cost you their normal price.',
    ],
    planning: { slip: 9, noise: 16, looksAhead: false, declares: true, boldness: 1 },
    severity: 1,
    gift: null,
  },
  commander: {
    id: 'commander', name: 'Commander', line: 'They cheat, by the rulebook.',
    summary: 'Each rival great power starts with 140 extra economy and 110 extra influence, has a fourth action every 2 turns, seldom misses its best move, plans a turn further ahead, works against whoever leads and attacks you more often, each zone beyond your third costs you three times as much to run, your countdown to an early win takes a turn longer, and crises and disasters cost you 25% more.',
    points: [
      'Each rival great power starts with 140 extra economy and 110 extra influence.',
      'Each has a fourth action every 2 turns.',
      'They seldom miss their best move, and plan a turn further ahead.',
      'They work against whoever leads. If that is you, congratulations.',
      'They attack you 1.9 times as readily.',
      'Each zone beyond your third costs you three times as much to run.',
      'Your countdown to an early win takes 1 turn longer.',
      'Crises and disasters cost you 25% more.',
    ],
    planning: { slip: 0, noise: 5, looksAhead: true, declares: true, boldness: 1.9 },
    severity: 1.25,
    upkeep: 3,
    longerClock: 1,
    extraAction: 2,
    gift: { to: 'rivals', economy: 140, influence: 110 },
  },
};

export const DIFFICULTIES: readonly DifficultyInfo[] =
  Object.values(LEVELS).map(({ id, name, line, summary, points }) => ({ id, name, line, summary, points }));

/** From 200 simulated matches per power against rivals of the default level, played by the competent bot of tests/engine/bots.ts. */
export const CHALLENGE: Partial<Record<FactionId, ChallengeRating>> = {
  russia: { stars: 1, why: 'Seven zones from the start, and each has discovered the ballot box.' },
  usa: { stars: 2, why: 'Three zones, strong friends, and a tone that is testing them.' },
  china: { stars: 3, why: 'No zones to start with, but everybody already owes you money.' },
  eu: { stars: 4, why: 'No zones, no ground forces, and 24 languages to apologise in.' },
};

const GREAT_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

export const difficultyOf = (state: GameState): DifficultyId => state.difficulty ?? DEFAULT_DIFFICULTY;

export const planningOf = (state: GameState): Planning => LEVELS[difficultyOf(state)].planning;

/** Multiplies the size of what a crisis or a bad event takes. */
export const eventSeverity = (state: GameState): number => LEVELS[difficultyOf(state)].severity;

/** Multiplies what a power pays for running a zone beyond the free ones. */
export const upkeepFactor = (state: GameState, faction: FactionId): number =>
  (faction === state.playerFaction ? LEVELS[difficultyOf(state)].upkeep ?? 1 : 1);

/** What a rule needs to know of a match to read its level. Without a power there is no player, and every number is the usual one. */
export type LevelView = Partial<Pick<GameState, 'difficulty' | 'playerFaction'>>;

/** Turns that this power's countdown to an early win takes longer than the rules say. */
export const longerClock = (state: LevelView, faction: FactionId): number =>
  (faction === state.playerFaction ? LEVELS[state.difficulty ?? DEFAULT_DIFFICULTY].longerClock ?? 0 : 0);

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
