import { describe, expect, it } from 'vitest';
import type { GameEvt } from '../../src/game/events';
import { GAME_ACTIONS } from '../../src/game/actions';
import { stageIsFree } from '../../src/game/acts';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

const POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];
const OWN = GAME_ACTIONS.filter(a => a.only);
const MATCHES = 5;

describe('rivals in the second act and with their own orders', () => {
  const events: GameEvt[] = [];
  const asRival: Partial<Record<FactionId, number>> = {};
  let freeTurns = 0;
  POWERS.forEach(player => {
    for (let seed = 31; seed < 31 + MATCHES; seed++) {
      const match = playMatch(player, seed, 'claimer', {
        onTurn: ({ game }) => { freeTurns += POWERS.filter(f => f !== player && stageIsFree(game, f)).length; },
      });
      events.push(...match.events.filter(e => e.actor !== player));
      POWERS.filter(f => f !== player).forEach(f => { asRival[f] = (asRival[f] ?? 0) + 1; });
    }
  });

  it.each(OWN.map(a => [a.only!, a.id] as const))('%s gives %s in most matches, and never every other turn', (faction, id) => {
    const given = events.filter(e => e.kind === 'policy' && e.actor === faction && e.data.actionId === id).length;
    const perMatch = given / asRival[faction]!;
    expect(perMatch).toBeGreaterThan(0.5);
    expect(perMatch).toBeLessThan(4);
  });

  it('pay for free project stages when it is worth the money, not whenever they can', () => {
    expect(freeTurns).toBeGreaterThan(0);
    const stages = events.filter(e => e.kind === 'project' && e.turn >= 7 && e.turn <= 14 && e.data.status !== 'opened').length;
    expect(stages).toBeGreaterThan(MATCHES);
    expect(stages).toBeLessThan(freeTurns);
  });
}, 240_000);
