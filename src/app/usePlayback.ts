import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import type { MapHandle } from '../features/map/types';
import { playSound } from '../audio/eventSounds';
import { getSettings } from '../features/settings/settingsStore';
import { effectsOf } from './orderEffects';
import { getAppState, setPresenter, useApp } from './store';

export interface PlaybackControls {
  /** Ends the beat on show in its final state and goes on with the next. */
  next(): void;
  /** Plays about four times as fast until it is called with false. */
  setFast(fast: boolean): void;
  /** Ends the whole film at once. The result is the same as watching it. */
  skipAll(): void;
}

/** The player has a battle to see: first the film, then the scene. Until both are over no picture may show how it ended. */
export const useBattlePending = (): boolean =>
  useApp(app => app.presenting === 'order' || app.moment?.kind === 'battle' || app.queue.some(m => m.kind === 'battle'));

/** Lets the map show each order and each finished turn, and returns the controls for what is playing. */
export const usePlayback = (mapRef: RefObject<MapHandle>): PlaybackControls => {
  const running = useRef<AbortController | null>(null);
  const lastEvents = useApp(app => app.lastEvents);
  const pending = useBattlePending();

  const controls = useMemo<PlaybackControls>(() => ({
    next: () => mapRef.current?.nextBeat(),
    setFast: fast => mapRef.current?.setFast(fast),
    skipAll: () => running.current?.abort(),
  }), [mapRef]);

  useEffect(() => {
    setPresenter(async (events, what, staged) => {
      const map = mapRef.current;
      // Without the map, as after it failed, playback ends at once and the briefing tells what happened.
      // The same goes for speed 'instant'.
      // How an attack ended is heard in its scene either way, so it counts as told.
      if (!map) return what === 'order';
      const state = getAppState().session?.game;
      if (what === 'order' && state) map.veil(state);
      // A cut scene has the stage: the veil is all it needs from the map.
      if (staged || getSettings().speed === 'instant') return what === 'order';
      if (what === 'order') playSound('move');
      const controller = new AbortController();
      running.current = controller;
      // Skipping must work at once even if the map is slow to notice the signal.
      const skipped = new Promise<void>(resolve => {
        controller.signal.addEventListener('abort', () => resolve(), { once: true });
      });
      const film = map.playTurn(events, controller.signal, { what, state });
      await Promise.race([film, skipped]);
      if (running.current === controller) running.current = null;
      return true;
    });
    return () => {
      running.current?.abort();
      setPresenter(null);
    };
  }, [mapRef]);

  // The scene has told how it ended: now the map may show it, in view where there is nothing else to look at.
  useEffect(() => {
    if (pending) return;
    const { moment, lastEvents: events } = getAppState();
    mapRef.current?.unveil(moment ? [] : events);
  }, [pending, mapRef]);

  // Everyday orders answer on the map while the player carries on.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || getAppState().presenting) return;
    effectsOf(lastEvents).forEach(effect => void map.playEffect(effect));
  }, [lastEvents, mapRef]);

  return controls;
};
