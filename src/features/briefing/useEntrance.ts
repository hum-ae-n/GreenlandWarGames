import { useEffect, useRef, useState } from 'react';

export const ENTRANCE_MS = 700;
/** A press this soon was meant for what stood here before. */
const GUARD_MS = 250;
/** The numbers are on the page by now, so they may start to count. */
const COUNT_MS = 260;

const LEAVE_ALONE = ['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'F5', 'F11', 'F12'];

const isOtherControl = (target: EventTarget | null, main: HTMLElement | null): boolean => {
  const control = target instanceof Element ? target.closest('button, a[href], input, select, textarea') : null;
  return !!control && control !== main;
};

/**
 * Runs the entrance and the keys of the briefing. Enter, Space and the main button always go on: one press, one step. Any other
 * key or click during the entrance only completes it, and on another button Enter and Space do that button's job.
 */
export const useEntrance = (still: boolean, main: React.RefObject<HTMLButtonElement>, onContinue: () => void) => {
  const [done, setDone] = useState(still);
  const [counting, setCounting] = useState(still);
  /** Completed by the player rather than by time, so nothing may keep moving. */
  const [skipped, setSkipped] = useState(still);
  const finished = useRef(still);
  const swallowed = useRef<string | null>(null);
  const next = useRef(onContinue);
  next.current = onContinue;

  useEffect(() => {
    const opened = performance.now();
    const finish = (): void => {
      finished.current = true;
      setDone(true);
      setCounting(true);
    };
    const count = window.setTimeout(() => setCounting(true), COUNT_MS);
    const timer = finished.current ? 0 : window.setTimeout(finish, ENTRANCE_MS);
    const swallow = (event: Event): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    const complete = (event: Event): void => {
      swallow(event);
      setSkipped(true);
      finish();
      // A click beside the button has taken the focus away from it.
      main.current?.focus({ preventScroll: true });
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (LEAVE_ALONE.includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
      const advances = event.key === 'Enter' || event.key === ' ';
      // A key still held down from ending the turn is not an answer to this dialog.
      if (event.repeat) {
        if (advances) swallow(event);
        return;
      }
      if (!finished.current && !(advances && performance.now() - opened > GUARD_MS)) {
        swallowed.current = event.key;
        complete(event);
        return;
      }
      // On the main button the browser turns the key into a click by itself.
      if (!advances || event.target === main.current || isOtherControl(event.target, main.current)) return;
      swallow(event);
      next.current();
    };
    // Some browsers press a focused button when Space is released, whatever happened on the way down.
    const onKeyUp = (event: KeyboardEvent): void => {
      if (event.key !== swallowed.current) return;
      swallowed.current = null;
      event.preventDefault();
    };
    const onClick = (event: MouseEvent): void => {
      if (!finished.current && !(event.target instanceof Element && main.current?.contains(event.target))) complete(event);
    };

    // On the window and before anything else, so the dialog around this never sees the first press.
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('click', onClick, true);
    // After the dialog has taken the focus for itself.
    const focus = window.setTimeout(() => main.current?.focus({ preventScroll: true }), 0);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(count);
      window.clearTimeout(focus);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('click', onClick, true);
    };
  }, [main]);

  return { done, counting, skipped };
};
