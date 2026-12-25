import { lazy } from 'react';

export { FinishBanner } from './FinishBanner';
export type { FinishBannerProps } from './FinishBanner';

// One is a choice made once, the other a scare that comes once. Neither belongs in the first load.
const importPanel = () => import('./AmbitionPanel');
const importCard = () => import('./CountdownCard');

export const AmbitionPanel = lazy(importPanel);
export const CountdownCard = lazy(importCard);

/** Fetches the panel and the card a little ahead of time, so that neither has to wait. */
export const preloadFinish = (): void => {
  // Only a head start: if this fails, the real request reports the problem.
  Promise.all([importPanel(), importCard()]).catch(() => undefined);
};
