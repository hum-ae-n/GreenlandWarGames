import { useSyncExternalStore } from 'react';
import type { MapStyleId } from '../map/styles';

export interface Settings {
  reducedMotion: boolean;
  shake: boolean;
  flashes: boolean;
  speed: 'normal' | 'fast' | 'instant';
  /** 0-100. */
  musicVolume: number;
  /** 0-100. */
  sfxVolume: number;
  muted: boolean;
  /** Ask before ending a turn with action points left. */
  confirmEndTurn: boolean;
  /** 'auto': a quiet turn is told by a slip over the map. 'full': every turn opens the whole briefing. */
  briefing: 'auto' | 'full';
  /** The scene before a new match. 'auto': in full once, then the short cut. */
  intro: 'auto' | 'full' | 'off';
  /** Single keys for End turn, zones and sections. See features/shortcuts. */
  shortcuts: boolean;
  /** The look of the map. One that this career has not opened yet is drawn as the usual one. See features/map/styles. */
  mapStyle: MapStyleId;
}

const KEY = 'arctic_dominion_settings';

const defaults = (): Settings => ({
  reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  shake: true,
  flashes: true,
  speed: 'normal',
  musicVolume: 30,
  sfxVolume: 60,
  muted: false,
  confirmEndTurn: true,
  briefing: 'auto',
  intro: 'auto',
  shortcuts: true,
  mapStyle: 'usual',
});

const LOOKS: readonly MapStyleId[] = ['usual', 'chart', 'night', 'war'];

const load = (): Settings => {
  try {
    const settings: Settings = { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    return LOOKS.includes(settings.mapStyle) ? settings : { ...settings, mapStyle: 'usual' };
  } catch {
    return defaults();
  }
};

let current: Settings | null = null;
const listeners = new Set<() => void>();

export const getSettings = (): Settings => (current ??= load());

export const updateSettings = (patch: Partial<Settings>): void => {
  current = { ...getSettings(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage can be blocked; settings then last for this visit only.
  }
  listeners.forEach(fn => fn());
};

export const subscribeSettings = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useSettings = (): Settings => useSyncExternalStore(subscribeSettings, getSettings);
