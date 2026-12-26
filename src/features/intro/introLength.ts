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

/** Null when no opening should play: the speed is instant, scenes are switched off, or each is wanted only once. */
export const introLength = (): 'full' | 'short' | null => {
  const { speed, intro, scenes } = getSettings();
  if (speed === 'instant' || intro === 'off' || scenes === 'off') return null;
  if (intro === 'full' || !seen()) return 'full';
  return scenes === 'first' ? null : 'short';
};
