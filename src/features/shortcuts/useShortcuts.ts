import { useEffect, useRef } from 'react';
import { getSettings } from '../settings/settingsStore';
import { shortcutFor } from './keys';
import type { ShortcutSection } from './keys';
import { toggleMusic } from './toggleMusic';

export interface ShortcutHandlers {
  /** Must ask about unspent points, as the button does. */
  endTurn(): void;
  /** Says why when the last order cannot be taken back. */
  undo(): void;
  /** 1 for the next zone of interest, -1 for the one before. */
  zone(step: 1 | -1): void;
  section(id: ShortcutSection): void;
  photo(): void;
  list(): void;
  close(): void;
}

/**
 * Something else has the screen. The caller's `enabled` says the same from the state of the app;
 * this also covers what the app does not know about. A dialog that is only fading out does not count.
 */
const isCovered = (): boolean =>
  document.documentElement.dataset.photo !== undefined
  || document.querySelector('.playback') !== null
  || [...document.querySelectorAll('[aria-modal="true"]')].some(el => !el.closest('[inert]'));

/** Listens for the keys in the table while `enabled` is true. The handlers may change on every render. */
export const useShortcuts = (handlers: ShortcutHandlers, enabled: boolean): void => {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      const shortcut = shortcutFor(event, { covered: isCovered(), on: getSettings().shortcuts });
      if (!shortcut) return;
      event.preventDefault();
      const run = latest.current;
      switch (shortcut.type) {
        case 'zone': return run.zone(shortcut.step);
        case 'section': return run.section(shortcut.id);
        case 'music': return toggleMusic();
        default: return run[shortcut.type]();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
};

/**
 * Moves the focus into a part of the screen that a shortcut has just opened, so that the next Tab lands inside it.
 * Waits for the part to be drawn. `selector` names the first of the parts that is there.
 */
export const focusInto = (selector: string): void => {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    if (!el.hasAttribute('tabindex')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  });
};
