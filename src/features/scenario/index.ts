import { Suspense, createElement, lazy } from 'react';
import type { FC } from 'react';
import type { GameSession } from '../../game/session';

const Card = lazy(() => import('./ScenarioCard').then(m => ({ default: m.ScenarioCard })));

/** The three orders from above, for the top of the Actions section. Fills the width it is given. Nothing in an ordinary match. */
export const ScenarioCard: FC<{ session: GameSession }> = ({ session }) =>
  (session.game.scenario ? createElement(Suspense, { fallback: null }, createElement(Card, { session })) : null);
