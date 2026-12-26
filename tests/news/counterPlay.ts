// Matches in which the player declares a goal and rivals work against it: the player answers one move and lets the next one pass.
import { ambitionChoices } from '../../src/game/ambitions';
import { runCommand } from '../../src/game/commands';
import { counterOf } from '../../src/game/countermoves';
import type { Countermove } from '../../src/game/countermoves';
import type { GameEvt } from '../../src/game/events';
import { ambitionOf } from '../../src/game/rules';
import type { AmbitionId } from '../../src/game/rules';
import type { GameCommand, GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import { theLine } from '../spine/followers';

export interface CounterMatch {
  session: GameSession;
  events: GameEvt[];
  /** Every move that waited for an answer, and whether it got one. */
  counters: { turn: number; move: Countermove; session: GameSession; answered: boolean; after: GameSession; news: GameEvt[] }[];
}

/** Each match declares the goal asked for, if it is on offer, and the first one otherwise. `onTurn` sees every finished turn before anything else happens. */
export const playCounters = (
  faction: FactionId, seed: number, goal?: AmbitionId, onTurn?: (session: GameSession) => void, answers: (nth: number) => boolean = nth => nth % 2 === 0,
): CounterMatch => {
  let { session, events } = playMatch(faction, seed, 'competent', { untilTurn: 7 });
  const counters: CounterMatch['counters'] = [];
  events = [...events];
  const run = (command: GameCommand): GameEvt[] | null => {
    const result = runCommand(session, command);
    if (!result.ok) return null;
    session = result.session;
    events.push(...result.events);
    return result.events;
  };
  while (!session.game.outcome) {
    onTurn?.(session);
    if (session.game.activeCrisis) run({ type: 'resolve_crisis', choiceId: session.game.activeCrisis.choices[0].id });
    if (session.game.nuclearPrompt) run({ type: 'resolve_nuclear', choice: 'deescalate' });
    if (session.game.outcome) break;
    if (!ambitionOf(session.game, faction)) {
      const choices = ambitionChoices(session);
      const choice = choices.find(c => c.id === goal) ?? choices[0];
      if (choice) run({ type: 'declare_ambition', ambition: choice.id });
    }
    const move = counterOf(session.game);
    if (move) {
      const before = session;
      const news = answers(counters.length)
        ? ['first', 'second'].reduce<GameEvt[] | null>((done, optionId) => done ?? run({ type: 'take_opportunity', opportunityId: move.offerId, optionId }), null) : null;
      counters.push({ turn: session.game.turn, move, session: before, answered: !!news, after: session, news: news ?? [] });
    }
    if (session.game.outcome) break;
    const order = theLine(session, Math.random);
    if (order && order.type !== 'take_opportunity') run(order);
    if (session.game.outcome) break;
    if (!run({ type: 'end_turn' })) break;
  }
  return { session, events, counters };
};
