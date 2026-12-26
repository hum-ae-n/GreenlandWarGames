// The place of the landmark in the Actions section. Nothing before turn 4, so the card and its picture come when they are due.
import { Suspense, lazy } from 'react';
import { RULES } from '../../game/rules';
import type { LandmarkCardProps } from './LandmarkCard';

const importCard = () => import('./LandmarkCard');
const Card = lazy(() => importCard().then(m => ({ default: m.LandmarkCard })));

/** Fetches the card, so that it is there with its turn. */
export const preloadLandmarks = (): void => {
  // Only a head start: if this fails, the card is asked for again when it is due.
  importCard().catch(() => undefined);
};

/** One turn before the first of them can be built. */
export const LANDMARKS_NEAR = RULES.landmarks.fromTurn - 1;

export const LandmarkCard: React.FC<LandmarkCardProps> = props =>
  (props.session.game.turn < RULES.landmarks.fromTurn ? null : <Suspense fallback={null}><Card {...props} /></Suspense>);
