// A rival's move against the goal that the player has declared, as everybody who talks about it reads it from the log.
// Known by the id of the event, never by its words. The rules are in game/countermoves.ts.
import type { GameEvt } from '../../game/events';
import type { FactionId } from '../../types/game';

export type CounterStep = 'raised' | 'answered' | 'ignored';

/** Which part of a countermove this event is, or null for everything else. The player settles it by answering, the rival by getting its way. */
export const counterStep = (evt: GameEvt, player: FactionId): CounterStep | null => {
  if (evt.kind !== 'world') return null;
  if (evt.data.eventId === 'counter_raised') return 'raised';
  if (evt.data.eventId !== 'counter_settled') return null;
  return evt.actor === player ? 'answered' : 'ignored';
};

/** The rival behind it, whichever side the event is written from. */
export const counterRival = (evt: GameEvt, player: FactionId): FactionId | null => {
  const rival = evt.actor === player ? evt.target : evt.actor;
  return rival && rival !== 'world' && rival !== player ? rival : null;
};
