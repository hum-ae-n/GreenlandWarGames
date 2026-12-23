import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { MapHandle } from '../features/map/types';
import { getSettings } from '../features/settings/settingsStore';
import { effectsOf } from './orderEffects';
import { getAppState, setPresenter, useApp } from './store';

/** Lets the map show each order and each finished turn, and returns the way to skip what is playing. */
export const usePlayback = (mapRef: RefObject<MapHandle>): (() => void) => {
  const running = useRef<AbortController | null>(null);
  const skip = useCallback(() => running.current?.abort(), []);
  const lastEvents = useApp(app => app.lastEvents);

  useEffect(() => {
    setPresenter(async (events, what) => {
      const map = mapRef.current;
      // No flat map (3D is on, or it failed) or no wish to watch: go straight to the moments.
      if (!map || getSettings().speed === 'instant') return;
      const controller = new AbortController();
      running.current = controller;
      // Skipping must work at once even if the map is slow to notice the signal.
      const skipped = new Promise<void>(resolve => {
        controller.signal.addEventListener('abort', () => resolve(), { once: true });
      });
      const shown = what === 'turn' ? events : events.filter(e => e.scope === 'you');
      await Promise.race([map.playTurn(shown, controller.signal), skipped]);
    });
    return () => {
      running.current?.abort();
      setPresenter(null);
    };
  }, [mapRef]);

  // Everyday orders answer on the map while the player carries on.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || getAppState().presenting) return;
    effectsOf(lastEvents).forEach(effect => void map.playEffect(effect));
  }, [lastEvents, mapRef]);

  return skip;
};
