// Whether the last order can be taken back. The rules work on a copy, so taking back is only putting the old session in place;
// what needs a rule is when that would be cheating: dice that have been read, forces that have been seen, answers that were heard.
import type { FactionId, GameState } from '../types/game';
import type { GameEvt } from './events';
import type { GameCommand, GameSession } from './session';
import { garrisonOf, isAlive } from './military';
import { MAJOR_POWERS } from './victory';
import { canSee } from './visibility';

const ANSWERS: readonly GameCommand['type'][] = ['resolve_crisis', 'resolve_nuclear', 'defer_crisis'];

/**
 * A rival great power has forces there to hide. What drifts over open water, or guards a harbour of Denmark, is no secret:
 * nearly every claim comes within sight of some of it, and then the order players most want back could never be taken back.
 */
const hasSecrets = (state: GameState, viewer: FactionId, zoneId: string): boolean => {
  const zone = state.zones[zoneId];
  return !!zone.controller && zone.controller !== viewer && MAJOR_POWERS.includes(zone.controller)
    && (garrisonOf(zone) > 0 || state.militaryUnits.some(u => u.location === zoneId && u.owner !== viewer && isAlive(u)));
};

/** A rival's zone whose forces were an estimate before the order and are an exact number after it. */
const revealed = ({ game: before }: GameSession, { game: after }: GameSession): string | undefined => {
  const me = after.playerFaction;
  return Object.keys(after.zones).find(id => hasSecrets(after, me, id) && !canSee(before, me, id) && canSee(after, me, id));
};

/** Null when the order can be taken back, otherwise a short sentence that says why not. */
export const undoProblem = (before: GameSession, after: GameSession, command: GameCommand, events: GameEvt[]): string | null => {
  if (command.type === 'end_turn' || before.game.turn !== after.game.turn) return 'The turn is over. History has gone to print.';
  if (after.game.outcome) return 'The match is over. Even the archive has gone home.';
  if (ANSWERS.includes(command.type)) return 'You have answered. The other side has already quoted you.';
  if (events.some(evt => evt.kind === 'battle')) return 'Shots have been fired. They do not come back.';
  if (events.some(evt => evt.kind === 'intel')) return 'You have read the report. Nobody unreads a report.';
  if (before.game.rng?.cursor !== after.game.rng?.cursor) return 'The dice have been rolled. They remember.';
  // An order may have opened a question, and a question is not answered by never having been asked.
  if (after.game.nuclearPrompt || (after.game.activeCrisis && after.game.activeCrisis.id !== before.game.activeCrisis?.id))
    return 'The world has noticed, and it has a question.';
  const zoneId = revealed(before, after);
  if (zoneId) return `You have looked into ${after.game.zones[zoneId].name}. It looked back.`;
  return null;
};
