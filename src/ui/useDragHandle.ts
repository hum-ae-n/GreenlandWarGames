import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';

const DRAG_START = 6;
const SNAP = 36;

interface DragHandle {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: () => void;
  /** Swallows the click a finished drag would cause, so the same element can also be a button. */
  onClickCapture: (event: { preventDefault(): void; stopPropagation(): void }) => void;
}

/** Drags a bottom sheet by its handle. The sheet follows the finger down; letting go reports the direction. */
export const useDragHandle = (sheet: RefObject<HTMLElement>, onDrop: (direction: 'up' | 'down') => void): DragHandle => {
  const start = useRef<number | null>(null);
  const moved = useRef(false);

  const reset = (): void => {
    start.current = null;
    if (sheet.current) sheet.current.style.transform = '';
  };

  return {
    onPointerDown: event => {
      start.current = event.clientY;
      moved.current = false;
    },
    onPointerMove: event => {
      if (start.current === null) return;
      const by = event.clientY - start.current;
      if (!moved.current && Math.abs(by) < DRAG_START) return;
      if (!moved.current) event.currentTarget.setPointerCapture(event.pointerId);
      moved.current = true;
      if (sheet.current) sheet.current.style.transform = `translateY(${Math.max(0, by)}px)`;
    },
    onPointerUp: event => {
      if (start.current === null) return;
      const by = event.clientY - start.current;
      reset();
      if (Math.abs(by) > SNAP) onDrop(by > 0 ? 'down' : 'up');
    },
    onPointerCancel: reset,
    onClickCapture: event => {
      if (!moved.current) return;
      moved.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
};
