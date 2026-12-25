// Matches and small states for the tests of acts, pacts, stories and treaty questions.
import { previewCommand, runCommand } from '../../src/game/commands';
import type { GameEvt } from '../../src/game/events';
import { openOffers } from '../../src/game/opportunities';
import type { Opportunity } from '../../src/game/opportunities';
import { createSession } from '../../src/game/session';
import type { CommandResult, GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';

export const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** A fresh match moved to a turn, with money to spare. */
export const at = (turn: number, faction: FactionId = 'usa', seed = 7): GameSession => {
  const s = createSession(faction, seed);
  s.game.turn = turn;
  Object.assign(s.game.factions[faction].resources, { influencePoints: 200, economicOutput: 200, legitimacy: 80, militaryReadiness: 60 });
  return s;
};

export const points = (s: GameSession, table: Partial<Record<FactionId, number>>): void => {
  (Object.entries(table) as [FactionId, number][]).forEach(([f, n]) => { s.game.factions[f].victoryPoints = n; });
};

export const offersOf = (s: GameSession, kind: Opportunity['kind']): Opportunity[] => openOffers(s.game).filter(o => o.kind === kind);

export const take = (s: GameSession, offer: Opportunity, optionId: string): CommandResult =>
  runCommand(s, { type: 'take_opportunity', opportunityId: offer.id, optionId });

export const canTake = (s: GameSession, offer: Opportunity, optionId: string) =>
  previewCommand(s, { type: 'take_opportunity', opportunityId: offer.id, optionId });

/** Answers whatever blocks the end of the turn, then ends it. */
export const endTurn = (session: GameSession): { session: GameSession; events: GameEvt[] } => {
  let s = session;
  const events: GameEvt[] = [];
  const run = (command: Parameters<typeof runCommand>[1]): void => {
    const result = runCommand(s, command);
    if (!result.ok) throw new Error(`${command.type}: ${result.reason}`);
    s = result.session;
    events.push(...result.events);
  };
  if (s.game.activeCrisis) run({ type: 'resolve_crisis', choiceId: s.game.activeCrisis.choices[s.game.activeCrisis.choices.length - 1].id });
  if (s.game.nuclearPrompt) run({ type: 'resolve_nuclear', choice: 'deescalate' });
  if (!s.game.outcome) run({ type: 'end_turn' });
  return { session: s, events };
};
