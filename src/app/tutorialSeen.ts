const KEY = 'arctic_dominion_tutorial_seen';

// Storage can be blocked. Then the tutorial is shown once per visit instead of once ever.
let seenThisVisit = false;

export const hasSeenTutorial = (): boolean => {
  if (seenThisVisit) return true;
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
};

export const markTutorialSeen = (): void => {
  seenThisVisit = true;
  try {
    localStorage.setItem(KEY, 'true');
  } catch {
    // Nothing to do: seenThisVisit covers this visit.
  }
};
