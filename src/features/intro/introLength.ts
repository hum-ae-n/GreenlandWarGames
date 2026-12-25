import { getSettings } from '../settings/settingsStore';

const KEY = 'arctic_dominion_intro_seen';

// Storage can be blocked. Then the scene is shown in full once a visit instead of once ever.
let seenThisVisit = false;

const seen = (): boolean => {
  if (seenThisVisit) return true;
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
};

/** Called when the full scene ends, by itself or by the player. */
export const markIntroSeen = (): void => {
  seenThisVisit = true;
  try {
    localStorage.setItem(KEY, 'true');
  } catch {
    // seenThisVisit covers this visit.
  }
};

/** Null when no intro should play: the speed is instant, or it is switched off. */
export const introLength = (): 'full' | 'short' | null => {
  const { speed, intro } = getSettings();
  if (speed === 'instant' || intro === 'off') return null;
  return intro === 'full' || !seen() ? 'full' : 'short';
};
