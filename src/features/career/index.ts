// What the rest of the game needs from the career. Importing this does not load the career page.
import { Suspense, createElement, lazy } from 'react';
import type { FC } from 'react';
import type { GameSession } from '../../game/session';
import type { NewMatch } from '../title/types';
import type { FrameId, MatchRecord } from '../recap/record';
import { frameOpen, readProfile, writeProfile } from './profile';
import type { CareerNews } from './profile';
import { tally } from './tally';

export type { CareerNews, DailyResult, Profile, ScenarioResult } from './profile';
export { readProfile, unlockedModifiers } from './profile';
export { CareerNewsList } from './CareerNewsList';

/**
 * Adds a finished match to the profile. Calling it again with the same record id changes nothing and gives the same
 * news. Null when the match cannot be counted. Never throws.
 */
export const recordMatch = (record: MatchRecord, session: GameSession): CareerNews | null => {
  try {
    const profile = readProfile();
    if (profile.seen.includes(record.id)) return profile.news[record.id] ?? null;
    const news = tally(profile, record, session);
    writeProfile(profile);
    return news;
  } catch (error) {
    console.warn('The career could not be updated:', error);
    return null;
  }
};

/** The frame chosen for share pictures. */
export const chosenFrame = (): FrameId => {
  const profile = readProfile();
  return frameOpen(profile, profile.frame) ? profile.frame : 'plain';
};

export interface CareerPanelProps {
  onClose(): void;
  /** Starts a ladder match. Without it the ladder is shown without its start buttons. */
  onStart?(match: NewMatch): void;
}

const Page = lazy(() => import('./CareerPage').then(m => ({ default: m.CareerPage })));

/** The page with statistics, achievements, unlocks, ladder and the last five matches. Loaded when first shown. */
export const CareerPanel: FC<CareerPanelProps> = props =>
  createElement(
    Suspense,
    { fallback: createElement('p', { role: 'status' }, 'Opening your career…') },
    createElement(Page, props),
  );
