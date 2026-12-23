/* eslint-disable @typescript-eslint/no-unused-vars -- a first version for others to build against; its owner fills it in and removes this line */
import type { DifficultyId } from '../../game/difficulty';
import type { EndType } from '../../game/events';
import type { ModifierId } from '../../game/modifiers';
import type { FactionId } from '../../types/game';
import type { FrameId, MatchRecord } from '../recap/record';

export interface DailyResult {
  date: string;
  faction: FactionId;
  result: 'victory' | 'defeat';
  type: EndType;
  points: number;
  /** 1-4 among the major powers. */
  place: number;
  turn: number;
}

export interface Profile {
  v: 1;
  played: number;
  won: number;
  wins: Partial<Record<FactionId, Partial<Record<EndType, number>>>>;
  /** Every ending seen, won or lost. */
  endings: EndType[];
  best: Partial<Record<FactionId, { points: number; difficulty: DifficultyId; playedAt: number }>>;
  /** Achievement id to the time it was earned. */
  achievements: Record<string, number>;
  /** Totals the hints count with, e.g. battles won. */
  counts: Record<string, number>;
  dailies: Record<string, DailyResult>;
  /** The highest rank that may be played. 0 until the ladder is open. */
  ladder: number;
  frame: FrameId;
  /** The last five matches, newest first. */
  recent: MatchRecord[];
}

export const emptyProfile = (): Profile => ({
  v: 1, played: 0, won: 0, wins: {}, endings: [], best: {}, achievements: {}, counts: {}, dailies: {}, ladder: 0,
  frame: 'plain', recent: [],
});

/** Never throws: a damaged or missing profile reads as an empty one. */
export const readProfile = (): Profile => emptyProfile();

/** Modifiers the player may choose. Every power and level is always open. */
export const unlockedModifiers = (_profile: Profile): ModifierId[] => [];
