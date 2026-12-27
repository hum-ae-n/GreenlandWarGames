// Grand projects and the contested objective, as cards. See dev.html for both in every state.
import { Suspense, lazy } from 'react';
import type { ProjectCardsProps } from './ProjectCards';
import type { FlashpointCardProps } from './FlashpointCard';

// On the first turn none of them can be paid for, so the first turn does without the list.
const importCards = () => import('./ProjectCards');
const Cards = lazy(() => importCards().then(m => ({ default: m.ProjectCards })));
export const ProjectCards: React.FC<ProjectCardsProps> = props =>
  (props.session.game.turn > 1 ? <Suspense fallback={null}><Cards {...props} /></Suspense> : null);

// Neither a contested zone nor a finished project comes in the first turns.
const importFlashpoint = () => import('./FlashpointCard');
const importDone = () => import('./ProjectDone');

const Flashpoint = lazy(() => importFlashpoint().then(m => ({ default: m.FlashpointCard })));
export const ProjectDone = lazy(() => importDone().then(m => ({ default: m.ProjectDone })));

/** Fetches all of it a little ahead of time. */
export const preloadProjects = (): void => {
  // Only a head start: if this fails, the real request reports the problem.
  Promise.all([importCards(), importFlashpoint(), importDone()]).catch(() => undefined);
};

export const FlashpointCard: React.FC<FlashpointCardProps> = props =>
  (props.session.game.flashpoints?.length ? <Suspense fallback={null}><Flashpoint {...props} /></Suspense> : null);
