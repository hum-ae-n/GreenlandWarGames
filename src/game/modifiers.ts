/* eslint-disable @typescript-eslint/no-unused-vars -- a first version for others to build against; its owner fills it in and removes this line */
import type { FactionId, GameState } from '../types/game';

/** One of the ids in MODIFIERS. */
export type ModifierId = string;

export interface ModifierInfo {
  id: ModifierId;
  /** Two or three words, e.g. "Early thaw". */
  name: string;
  /** One sentence with the numbers. It states everything the modifier does. */
  text: string;
  /** For the player: easier, harder, or only different. */
  feel: 'easier' | 'harder' | 'different';
  /** Cannot be combined with these. */
  clashes?: readonly ModifierId[];
}

export interface LadderRule {
  /** 1-8. A match at rank n is on Commander with rules 1 to n. */
  rank: number;
  name: string;
  text: string;
}

declare module '../types/game' {
  interface GameState {
    /** Missing in matches saved before round 4. Read it with modifiersOf. */
    modifiers?: ModifierId[];
    /** Set for a match on the challenge ladder. */
    ladderRank?: number;
    /** The UTC date of a daily operation, "2026-05-31". */
    daily?: string;
  }
}

export const MAX_MODIFIERS = 3;

export const MODIFIERS: readonly ModifierInfo[] = [];

export const LADDER: readonly LadderRule[] = [];

/** The modifiers of a match that this version knows. */
export const modifiersOf = (state: GameState): ModifierInfo[] =>
  MODIFIERS.filter(m => state.modifiers?.includes(m.id));

export const hasModifier = (state: GameState, id: ModifierId): boolean => state.modifiers?.includes(id) ?? false;

/** Can these be played together: known, no clash, at most MAX_MODIFIERS. */
export const canCombine = (ids: readonly ModifierId[]): boolean =>
  ids.length <= MAX_MODIFIERS && ids.every(id => {
    const info = MODIFIERS.find(m => m.id === id);
    return !!info && !info.clashes?.some(other => ids.includes(other));
  });

/** Stores the choice and changes the opening position. Called once, by createSession, right after applyDifficulty. */
export const applyModifiers = (state: GameState, ids: readonly ModifierId[], ladderRank?: number): void => {
  if (ids.length > 0) state.modifiers = [...ids];
  if (ladderRank) state.ladderRank = ladderRank;
};

/** What modifiers and ladder rules do turn by turn. Called by resolveTurn right after runWorldEvents. */
export const stepModifiers = (_state: GameState): void => undefined;

/** False when a power may not use a policy or zone order in this match, e.g. covert orders. The reason is for the player. */
export const banned = (_state: GameState, _actor: FactionId, _actionId: string): string | null => null;
