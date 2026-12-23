import type { GameEvt } from '../../game/events';

export const MAX_SHOWN = 2;

/** One event has the same key every time it is passed in, so nothing is shown twice. */
export const eventKey = (evt: GameEvt): string => `${evt.turn}|${evt.id}|${evt.title}`;

/**
 * Toasts answer the player's own orders and nothing else.
 *
 * 1. Only events with scope 'you' count. What rivals and the world do is told by the map, the briefing and the log.
 * 2. A batch that holds an `income` event is a finished turn, and all of it belongs to the briefing. The rules pay
 *    income in every End Turn and in no other command, so its presence tells a turn's result from an order's.
 * 3. A crisis is answered or put off in a dialog that shows the result and what followed, so nothing is said again.
 * 4. At most two are kept: the most important, in the order they happened.
 */
export const toastsFrom = (batch: GameEvt[]): GameEvt[] => {
  const toldInDialog = (evt: GameEvt): boolean =>
    evt.kind === 'crisis_resolved' || (evt.kind === 'crisis' && evt.scope === 'you');
  if (batch.some(evt => evt.kind === 'income' || toldInDialog(evt))) return [];
  const mine = batch.filter(evt => evt.scope === 'you');
  const best = new Set([...mine].sort((a, b) => b.importance - a.importance).slice(0, MAX_SHOWN));
  return mine.filter(evt => best.has(evt));
};
