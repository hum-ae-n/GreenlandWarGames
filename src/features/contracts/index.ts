import { lazy } from 'react';

/** Treaties, deals and the sanctions against the player. Fetched when the tab is first opened. */
export const ContractList = lazy(() => import('./ContractList'));
export { EndingTreaties } from './EndingTreaties';
