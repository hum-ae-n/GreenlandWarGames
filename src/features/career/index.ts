/* eslint-disable @typescript-eslint/no-unused-vars -- a first version for others to build against; its owner fills it in and removes this line */
import type { FC } from 'react';
import type { GameSession } from '../../game/session';
import type { FrameId, MatchRecord } from '../recap/record';
import type { DailyResult } from './profile';

export type { DailyResult, Profile } from './profile';

/** What one match added to the career. */
export interface CareerNews {
  /** The profile's new achievements, with their names. */
  achievements: { id: string; name: string; text: string }[];
  /** What can be chosen from now on, as the player reads it. */
  unlocked: string[];
  /** Set when a ladder rank was won or the ladder opened. */
  ladder: string | null;
  /** The daily result, and whether this attempt was the one that counted. */
  daily: { result: DailyResult; counted: boolean } | null;
  /** True when this match beat the best score with this power. */
  best: boolean;
}

/** Adds a finished match to the profile. Calling it again with the same record id changes nothing and gives the same news. */
export const recordMatch = (_record: MatchRecord, _session: GameSession): CareerNews | null => null;

/** The frame chosen for share pictures. */
export const chosenFrame = (): FrameId => 'plain';

/** The page with statistics, achievements, unlocks, ladder and the last five matches. */
export const CareerPanel: FC<{ onClose(): void }> = () => null;

/** The lines on the end screen about what this match added. */
export const CareerNewsList: FC<{ news: CareerNews }> = () => null;
