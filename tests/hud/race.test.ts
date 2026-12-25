import { describe, expect, it, vi } from 'vitest';
import { raceTable } from '../../src/features/goals/VictoryRace';
import { runCommand } from '../../src/game/commands';
import { createSession } from '../../src/game/session';
import type { GameCommand, GameSession } from '../../src/game/session';
import { pointParts, standings } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 120_000 });

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** The number, the parts, the places and the headline all have to tell one story. */
const check = (session: GameSession): void => {
  const { game } = session;
  const { rows, title } = raceTable(session);
  expect(rows).toHaveLength(4);
  rows.forEach((row, i) => {
    const live = Math.round(Object.values(pointParts(game, row.faction)).reduce((sum, n) => sum + n, 0));
    expect(row.points).toBe(live);
    expect(row.parts.reduce((sum, p) => sum + p.points, 0)).toBe(row.points);
    expect(row.now + row.pending).toBe(row.points);
    expect(row.now).toBe(standings(game).find(s => s.faction === row.faction)!.points);
    expect(row.place).toBe(['1st', '2nd', '3rd', '4th'][i]);
    if (i > 0) expect(rows[i - 1].points).toBeGreaterThanOrEqual(row.points);
  });
  const mine = rows.find(row => row.faction === game.playerFaction)!;
  const gap = mine === rows[0] ? mine.points - rows[1].points : rows[0].points - mine.points;
  expect(title).toMatch(gap === 0 ? /level on points/ : new RegExp(`by ${gap} points?$`));
};

/** The first order of a few kinds that goes through. */
const giveAnOrder = (session: GameSession): GameSession => {
  for (const zoneId of Object.keys(session.game.zones)) {
    for (const actionId of ['claim', 'pressure', 'extract', 'negotiate'] as const) {
      const command: GameCommand = { type: 'zone_action', actionId, zoneId };
      const result = runCommand(session, command);
      if (result.ok) return result.session;
    }
  }
  return session;
};

describe('the race adds up', () => {
  it.each(POWERS)('for %s before and after orders', faction => {
    for (const turn of [1, 4, 9]) {
      const before = playMatch(faction, 41, 'competent', { untilTurn: turn }).session;
      if (before.game.outcome) continue;
      check(before);
      check(giveAnOrder(giveAnOrder(before)));
    }
  });

  it('shows the turn as it would end, with what the orders added', () => {
    const session = createSession('usa', 4);
    const after = giveAnOrder(session);
    const mine = (s: GameSession) => raceTable(s).rows.find(row => row.faction === 'usa')!;
    expect(mine(after).now).toBe(mine(session).now);
    expect(mine(after).points).not.toBe(mine(session).points);
  });
});
