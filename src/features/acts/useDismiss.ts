import { useEffect, useRef } from 'react';
import { skipToEnd } from '../../app/store';

const KEYS = [' ', 'Enter', 'Escape'];

/** Escape goes on to the end of the turn as well, where there is more to pass. Space, Enter and Escape close the card, wherever the focus is, and nothing behind it hears them. A control marked data-keeps answers for itself. */
export const useDismiss = (close: () => void): void => {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!KEYS.includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== 'Escape' && event.target instanceof Element && event.target.closest('[data-keeps]')) return;
      event.preventDefault();
      event.stopPropagation();
      // The key that ended the turn may still be held down.
      if (event.repeat) return;
      if (event.key === 'Escape' && skipToEnd()) return;
      latest.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
};
