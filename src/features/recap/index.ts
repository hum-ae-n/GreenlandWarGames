import { createElement, lazy, Suspense } from 'react';
import type { ComponentType, FC } from 'react';
import type { FrameId, MatchRecord } from './record';

export { buildRecord } from './build';
export { isRecord, ownersAt } from './record';
export type { Award, AwardId, FrameId, MatchRecord, RecordTurn } from './record';

// The drawing is fetched when one of these is first shown. Importing this file costs only the record.
const later = <P extends object>(load: () => Promise<{ default: ComponentType<P> }>): FC<P> => {
  const Loaded = lazy(load) as unknown as ComponentType<P>;
  return props => createElement(Suspense, { fallback: null }, createElement(Loaded, props));
};

/** The 20-40 second film of the match. Calls onDone once, at the end or when skipped. */
export const Recap = later<{ record: MatchRecord; onDone(): void }>(() => import('./Recap').then(m => ({ default: m.Recap })));

/** The map turn by turn: play, pause, scrub, save as video where possible. */
export const Replay = later<{ record: MatchRecord }>(() => import('./Replay').then(m => ({ default: m.Replay })));

/** The share picture with its buttons. */
export const ShareCard = later<{ record: MatchRecord; frame?: FrameId }>(() => import('./ShareCard').then(m => ({ default: m.ShareCard })));
