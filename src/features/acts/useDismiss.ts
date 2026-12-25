import { useEffect, useRef } from 'react';

const KEYS = [' ', 'Enter', 'Escape'];

/** Space, Enter and Escape close the card, wherever the focus is, and nothing behind it hears them. */
export const useDismiss = (close: () => void): void => {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!KEYS.includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      // The key that ended the turn may still be held down.
      if (!event.repeat) latest.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
};
