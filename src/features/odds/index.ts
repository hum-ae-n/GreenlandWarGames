import { createElement, lazy, Suspense } from 'react';
import type React from 'react';
import type { GameSession } from '../../game/session';

export { OddsLine } from './OddsLine';
export { slate } from './slate';

const Board = lazy(() => import('./OddsBoard').then(m => ({ default: m.OddsBoard })));

/** All four great powers with their odds, the movement over the match and one remark. For the Objectives panel. Null before the first turn is over. */
export const OddsBoard: React.FC<{ session: GameSession }> = props =>
  createElement(Suspense, { fallback: null }, createElement(Board, props));
