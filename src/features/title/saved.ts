import { autosaveInfo } from '../save/saveStore';
import type { SavedMatch } from './types';

/** The match in the autosave, or null when there is none that opens. */
export const readSavedMatch = (): SavedMatch | null => {
  const { summary } = autosaveInfo();
  if (!summary) return null;
  const { faction, turn, year, season } = summary;
  return { faction, turn, date: `${season === 'winter' ? 'Winter' : 'Summer'} ${year}` };
};
