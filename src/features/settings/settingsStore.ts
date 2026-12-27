import { useSyncExternalStore } from 'react';
import type { MapStyleId } from '../map/styles';
import { SETTINGS_KEY as KEY } from '../map/util';
import type { Pictures } from '../map/util';

export interface Settings {
  reducedMotion: boolean;
  shake: boolean;
  /** After the flight to a zone the camera circles it once. See features/map/orbit. */
  droneShot: boolean;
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
  /** Cut scenes, the opening and the endings included. 'first': each kind once in this browser, and then no more. */
  scenes: 'on' | 'first' | 'off';
  /** The opening alone. 'auto': in full once, then the short cut. From before `scenes`, which the panel now shows instead. */
  intro: 'auto' | 'full' | 'off';
  /** Single keys for End turn, zones and sections. See features/shortcuts. */
  shortcuts: boolean;
  /** The look of the map. One that this career has not opened yet is drawn as the usual one. See features/map/styles. */
  mapStyle: MapStyleId;
  /** Where pictures live: 'memory' is safe, 'card' is fast. Read by features/map/util when the page loads, and only then. */
  pictures: Pictures;
}

const defaults = (): Settings => ({
  reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  shake: true,
  droneShot: true,
  flashes: true,
  speed: 'normal',
  musicVolume: 30,
  sfxVolume: 60,
  muted: false,
  confirmEndTurn: true,
  briefing: 'auto',
  scenes: 'on',
  intro: 'auto',
  shortcuts: true,
  mapStyle: 'usual',
  pictures: 'auto',
});

const LOOKS: readonly MapStyleId[] = ['usual', 'chart', 'night', 'war'];

const PICTURES: readonly Pictures[] = ['auto', 'memory', 'card'];

const SCENES: readonly Settings['scenes'][] = ['on', 'first', 'off'];

const load = (): Settings => {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const settings: Settings = { ...defaults(), ...stored };
    // Whoever had switched off the opening before there were other scenes wants none of those either.
    if (!SCENES.includes(stored.scenes!)) settings.scenes = stored.intro === 'off' ? 'off' : 'on';
    if (!PICTURES.includes(settings.pictures)) settings.pictures = 'auto';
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
