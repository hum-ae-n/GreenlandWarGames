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

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const covered = (a: Box, b: Box): number =>
  Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left))
  * Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));

const GAP = 8;

export interface Spot {
  left: number;
  top: number;
  /** False when there is no room anywhere: the message then waits. */
  free: boolean;
}

/**
 * Where the messages go when the guide has a card up: at home if that is free, or else the nearest place in the room
 * that covers neither the card nor what it points at. `soft` lists what is better left free, but may be covered.
 */
export const dodge = (home: Box, room: Box, hard: Box[], soft: Box[] = []): Spot => {
  const { width, height } = home;
  const blocked = (left: number, top: number, boxes: Box[]): number =>
    boxes.reduce((sum, box) => sum + covered({ left, top, width, height }, box), 0);
  if (blocked(home.left, home.top, hard) === 0) return { left: home.left, top: home.top, free: true };
  const right = room.left + room.width - width;
  const bottom = room.top + room.height - height;
  const spots: [number, number][] = [];
  [...hard, ...soft].forEach(box => {
    const tops = [box.top - height - GAP, box.top + box.height + GAP];
    const lefts = [box.left - width - GAP, box.left + box.width + GAP];
    tops.forEach(top => spots.push([home.left, top], [box.left, top], [room.left, top], [right, top]));
    lefts.forEach(left => spots.push([left, home.top], [left, room.top], [left, bottom]));
  });
  [room.left, right].forEach(left => spots.push([left, room.top], [left, bottom]));
  let best = { left: home.left, top: home.top, cost: Infinity };
  spots.forEach(([x, y]) => {
    const left = Math.max(room.left, Math.min(x, right));
    const top = Math.max(room.top, Math.min(y, bottom));
    const cost = blocked(left, top, hard) * 1000 + blocked(left, top, soft) * 10 + Math.hypot(left - home.left, top - home.top);
    if (cost < best.cost) best = { left, top, cost };
  });
  return { left: best.left, top: best.top, free: blocked(best.left, best.top, hard) === 0 };
};
