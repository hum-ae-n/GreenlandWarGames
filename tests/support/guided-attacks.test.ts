import { describe, expect, it, vi } from 'vitest';
import { createSession } from '../../src/game/session';
import { GUIDED_CAMPAIGNS_FROM } from '../../src/game/support';
import { mayPlan } from '../../src/game/threats';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 600_000 });

describe('a guided match (ISS-361)', () => {
  it('has nobody planning an attack before the walkthrough is over', () => {
    const { game } = createSession('usa', 6);
    const zone = Object.values(game.zones).find(z => z.controller === 'usa')!.id;
    game.turn = GUIDED_CAMPAIGNS_FROM - 1;
    expect(mayPlan(game, 'russia', zone)).toBe(true);
    game.guided = true;
    expect(mayPlan(game, 'russia', zone)).toBe(false);
    game.turn = GUIDED_CAMPAIGNS_FROM;
    expect(mayPlan(game, 'russia', zone)).toBe(true);
  });

  it('never announces one early, whoever plays', () => {
    for (const faction of MAJOR_POWERS) for (let seed = 1; seed <= 8; seed++) {
      const from = createSession(faction, seed);
      from.game.guided = true;
      playMatch(faction, seed, 'claimer', { from, untilTurn: GUIDED_CAMPAIGNS_FROM, onTurn: ({ game }) => {
        expect((game.attackPlans ?? []).length, `${faction} ${seed}, turn ${game.turn}`).toBe(0);
      } });
    }
  });
});
