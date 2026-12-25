// The one dry line under a finished turn.
import type { GameEvt } from '../../game/events';
import type { GameSession } from '../../game/session';
import { lastFinishedTurn } from '../news/calendar';
import { late } from '../news/late';

export interface Gag { id: string; text: string }

/** The first turn with a joke. Before it nothing has happened that could be laughed about. */
export const FIRST_TURN = 2;

/** The jokes, and who tells which when. The first is due after the second turn, so they come with the end of the first. */
export const jokes = late(() => import('./tell'));

/** The joke this finished turn has earned, or null. The same after a reload. There is none while the jokes are still on their way. */
export const gagFor = (session: GameSession, events: GameEvt[]): Gag | null => {
  if (session.game.outcome || lastFinishedTurn(session.game) < FIRST_TURN) return null;
  const book = jokes.get();
  if (!book) void jokes.load();
  return book?.tellGag(session, events) ?? null;
};
