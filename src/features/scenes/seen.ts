// What this browser has shown before, in any match, for players who want each scene only once.
import { getSettings } from '../settings/settingsStore';
import type { SceneKind } from './types';

const KEY = 'arctic_dominion_scenes_seen';

// Storage can be blocked. Then this copy covers the visit.
let seen: string[] | null = null;

const known = (): string[] => {
  if (seen) return seen;
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    seen = Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    seen = [];
  }
  return seen;
};

/** `id` is the kind of a scene, or "end:" and the kind of an ending. */
export const markSceneSeen = (id: string): void => {
  if (known().includes(id)) return;
  seen = [...known(), id];
  try {
    localStorage.setItem(KEY, JSON.stringify(seen));
  } catch {
    // The copy above covers this visit.
  }
};

/** Whether the settings let this one play now. */
export const sceneWanted = (id: SceneKind | `end:${string}`): boolean => {
  const { scenes, speed } = getSettings();
  return scenes !== 'off' && speed !== 'instant' && (scenes === 'on' || !known().includes(id));
};
