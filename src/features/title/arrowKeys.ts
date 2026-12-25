import type { KeyboardEvent } from 'react';

const WAYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
};

/** Moves the focus to the nearest button that lies in the direction of the arrow key. */
export const moveByArrow = (event: KeyboardEvent<HTMLElement>): void => {
  const way = WAYS[event.key];
  const from = event.target;
  // Fields and choices have a use of their own for these keys.
  if (!way || event.altKey || event.ctrlKey || event.metaKey || !(from instanceof HTMLButtonElement)) return;
  const [dx, dy] = way;
  const a = from.getBoundingClientRect();
  let best: HTMLButtonElement | null = null;
  let bestScore = Infinity;
  for (const button of event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')) {
    if (button === from) continue;
    const b = button.getBoundingClientRect();
    if (!b.width) continue;
    // Rows line up at their left edge: from a wide button, down leads to the first of two narrow ones.
    const x = dy ? b.left - a.left : b.left + b.width / 2 - a.left - a.width / 2;
    const y = b.top + b.height / 2 - a.top - a.height / 2;
    const ahead = x * dx + y * dy;
    const aside = Math.abs(x * dy + y * dx);
    if (ahead < 8 || aside > ahead * 1.5 + 260 * Math.abs(dy)) continue;
    const score = ahead + aside * 1.8;
    if (score < bestScore) {
      bestScore = score;
      best = button;
    }
  }
  if (!best) return;
  event.preventDefault();
  best.focus();
};
