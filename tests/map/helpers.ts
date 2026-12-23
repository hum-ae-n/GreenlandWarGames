import type { FactionId } from '../../src/types/game';
import type { BattleReport, GameEvt } from '../../src/game/events';
import { runCommand } from '../../src/game/commands';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { captionText } from '../../src/features/map/captions';
import type { Beat } from '../../src/features/map/playback';

export const { game } = createSession('usa', 1);
export const everywhere = (): boolean => true;

let id = 0;
export const event = (patch: Partial<GameEvt>): GameEvt =>
  ({ id: `e${++id}`, turn: 1, scope: 'rival', actor: 'russia', importance: 2, title: '', text: '', ...patch }) as GameEvt;

export const claim = (actor: FactionId, zoneId: string): GameEvt =>
  event({ kind: 'claim', actor, zoneId, data: { previousOwner: null } });

export const capture = (actor: FactionId, zoneId: string, previousOwner: FactionId): GameEvt =>
  event({ kind: 'capture', actor, zoneId, target: previousOwner, data: { previousOwner } });

export const battle = (attacker: FactionId, zoneId: string, defender: FactionId, success = true): GameEvt =>
  event({
    kind: 'battle', actor: attacker, zoneId, target: defender, importance: 3,
    data: { attacker, defender, zoneId, success, captured: success, attackerUnits: [], defenderUnits: [] } as unknown as BattleReport,
  });

export const move = (actor: FactionId, ...path: string[]): GameEvt =>
  event({ kind: 'move', actor, importance: 1, zoneId: path[path.length - 1], data: { unitIds: [], unitType: 'surface_fleet', path } });

export const news = (title: string, patch: Partial<GameEvt> = {}): GameEvt =>
  event({ kind: 'world', actor: 'world', scope: 'world', title, text: 'First. Second.', data: { eventId: 'x' }, ...patch } as Partial<GameEvt>);

export const income = (text = '+61 economy, +15 influence'): GameEvt =>
  event({ kind: 'income', actor: 'usa', scope: 'you', importance: 1, title: `Income: ${text}`, data: { delta: { economicOutput: 61 } } });

export const words = (b: Beat): string => captionText(b.caption);

/** Real turns of a passive player, with the state before and after each. */
export const realTurns = (faction: FactionId, seed: number, count: number): { before: GameSession; after: GameSession; events: GameEvt[] }[] => {
  const turns = [];
  let session = createSession(faction, seed);
  for (let i = 0; i < count && !session.game.outcome; i++) {
    // Nothing may stay unanswered, or the turn cannot end.
    const crisis = session.game.activeCrisis;
    for (const choice of crisis?.choices ?? []) {
      const answer = runCommand(session, { type: 'resolve_crisis', choiceId: choice.id });
      if (answer.ok) {
        ({ session } = answer);
        break;
      }
    }
    if (session.game.nuclearPrompt) ({ session } = runCommand(session, { type: 'resolve_nuclear', choice: 'deescalate' }));
    const result = runCommand(session, { type: 'end_turn' });
    if (!result.ok) break;
    turns.push({ before: session, after: result.session, events: result.events });
    ({ session } = result);
  }
  return turns;
};
