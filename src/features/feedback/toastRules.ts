import type { GameEvt } from '../../game/events';

/** One event has the same key every time it is passed in, so nothing is shown twice. */
export const eventKey = (evt: GameEvt): string => `${evt.turn}|${evt.id}|${evt.title}`;

export interface Message {
  key: string;
  /** What the order did first of all. Its title and colour are the message's. */
  main: GameEvt;
  /** The main event's text, and the titles of up to two others that came with it. */
  text: string;
}

const MORE = 2;

const sentence = (text: string): string => (/[.!?]$/.test(text) ? text : `${text}.`);

/**
 * Messages answer the player's own orders and nothing else, with one message for each order.
 *
 * 1. Only events with scope 'you' count. What rivals and the world do is told by the map, the briefing and the log.
 * 2. A batch that holds an `income` event is a finished turn, and all of it belongs to the briefing. The rules pay
 *    income in every End Turn and in no other command, so its presence tells a turn's result from an order's.
 * 3. A crisis is answered or put off in a dialog that shows the result and what followed, so nothing is said again.
 * 4. The most important event leads, and of equal ones the first. The others are added to its text.
 *
 * Null when there is nothing to say. What the screen shows already is left out by ToastStack, which can see it.
 */
export const messageFrom = (batch: GameEvt[]): Message | null => {
  const toldInDialog = (evt: GameEvt): boolean =>
    evt.kind === 'crisis_resolved' || (evt.kind === 'crisis' && evt.scope === 'you');
  if (batch.some(evt => evt.kind === 'income' || toldInDialog(evt))) return null;
  const [main, ...others] = batch.filter(evt => evt.scope === 'you').sort((a, b) => b.importance - a.importance);
  if (!main) return null;
  const more = others.filter(evt => evt.title !== main.title).slice(0, MORE);
  return { key: eventKey(main), main, text: [main.text, ...more.map(evt => evt.title)].filter(Boolean).map((part, _, all) => (all.length > 1 ? sentence(part) : part)).join(' ') };
};
