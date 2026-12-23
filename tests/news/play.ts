// A scripted player that only uses runCommand. Kept here so the news and briefing tests do not lean on other suites.
import { runCommand } from '../../src/game/commands';
import type { GameEvt } from '../../src/game/events';
import { suggestForce } from '../../src/game/operations';
import type { CommandResult, GameCommand, GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { TECH_TREE } from '../../src/game/technology';
import type { FactionId } from '../../src/types/game';

export interface PlayOptions {
  untilTurn?: number;
  /** Claims, researches and attacks. Without it the player only answers what is asked. */
  active?: boolean;
  onOrder?: (command: GameCommand, result: CommandResult) => void;
  /** After each End Turn, with everything that belongs to the turn that ended. */
  onTurn?: (before: GameSession, after: GameSession, events: GameEvt[]) => void;
}

export const play = (faction: FactionId, seed: number, options: PlayOptions = {}): GameSession => {
  const { untilTurn = Infinity, active = true, onOrder, onTurn } = options;
  let session = createSession(faction, seed);
  const run = (command: GameCommand): CommandResult => {
    const result = runCommand(session, command);
    session = result.session;
    onOrder?.(command, result);
    return result;
  };
  for (let i = 0; i < 40 && session.game.turn < untilTurn && !session.game.outcome; i++) {
    const { game } = session;
    if (game.activeCrisis) run({ type: 'resolve_crisis', choiceId: game.activeCrisis.choices[0].id });
    if (session.game.nuclearPrompt) run({ type: 'resolve_nuclear', choice: 'deescalate' });
    if (active) {
      if (!session.tech.currentResearch) Object.keys(TECH_TREE).forEach(techId => run({ type: 'start_research', techId }));
      Object.keys(game.zones).forEach(zoneId => run({ type: 'zone_action', actionId: 'claim', zoneId }));
      Object.values(session.game.zones).filter(z => z.controller && z.controller !== faction).forEach(zone => {
        const unitIds = suggestForce(session.game, faction, 'invasion', zone.id);
        if (unitIds.length > 0) run({ type: 'operation', operation: 'invasion', unitIds, zoneId: zone.id });
      });
    }
    const before = session;
    const { ok, events } = run({ type: 'end_turn' });
    // An answer to a crisis can end the match before the turn does.
    if (ok) onTurn?.(before, session, events);
  }
  return session;
};

export const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
