// Money with nothing to buy: orders that bring nothing any more are refused, for everybody, and what a full treasury loses is said.
import { describe, expect, it } from 'vitest';
import { spillOf } from '../../src/app/hud';
import { lostLine } from '../../src/features/briefing/summary';
import { NO_BENEFIT, checkPolicy } from '../../src/game/actions';
import { runCommand } from '../../src/game/commands';
import { breakersNeeded, fleetNeeded } from '../../src/game/ice';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { bestUse, moneyLost } from '../../src/game/unspent';
import { MAJOR_POWERS } from '../../src/game/victory';
import { zoneYield } from '../../src/game/zoneActions';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

const rich = (me: FactionId, ships: number, turn = 8): GameSession => {
  const session = createSession(me, 4);
  Object.assign(session.game.factions[me].resources, { economicOutput: 300, influencePoints: 200, icebreakerCapacity: ships });
  session.game.turn = turn;
  return session;
};

describe('icebreakers', () => {
  it('are refused once they open every zone and pay all they can, and not before', () => {
    const { game } = rich('usa', 0);
    const enough = fleetNeeded(game);
    expect(enough).toBeGreaterThanOrEqual(10);
    Object.keys(game.zones).forEach(id => expect(breakersNeeded(game, id, 'winter')).toBeLessThanOrEqual(enough));
    expect(checkPolicy(rich('usa', enough - 1).game, 'usa', 'icebreaker_construction').ok).toBe(true);
    const check = checkPolicy(rich('usa', enough).game, 'usa', 'icebreaker_construction');
    expect(check).toMatchObject({ ok: false });
    expect(check.reason).toMatch(new RegExp(`^${NO_BENEFIT}\\. ${enough} icebreakers`));
  });

  it('really bring nothing beyond that', () => {
    const enough = fleetNeeded(rich('russia', 0).game);
    const [few, many] = [rich('russia', enough).game, rich('russia', enough + 20).game];
    Object.values(few.zones).filter(z => z.controller === 'russia')
      .forEach(z => expect(zoneYield(few, 'russia', 'extract', z.id)).toEqual(zoneYield(many, 'russia', 'extract', z.id)));
  });

  it('count those on order, and those that would come too late', () => {
    const session = rich('china', fleetNeeded(rich('china', 0).game) - 2);
    const ordered = runCommand(session, { type: 'policy', actionId: 'icebreaker_construction' });
    expect(ordered.ok, ordered.reason).toBe(true);
    ordered.session.game.turn++;
    delete ordered.session.game.usedThisTurn;
    expect(checkPolicy(ordered.session.game, 'china', 'icebreaker_construction').reason).toMatch(/are coming/);
    expect(checkPolicy(rich('eu', 2, RULES.maxTurns - 1).game, 'eu', 'icebreaker_construction').reason).toMatch(NO_BENEFIT);
  });

  it('are never bought by a rival that has enough', () => {
    for (const seed of [2, 5]) playMatch('eu', seed, 'passive', { onTurn: ({ game }) => {
      const late = (game.log ?? []).filter(e => e.kind === 'policy' && e.turn === game.turn - 1 && e.data.actionId === 'icebreaker_construction');
      late.forEach(e => expect(game.factions[e.actor as FactionId].resources.icebreakerCapacity).toBeLessThan(fleetNeeded(game) + 1));
    } });
  });
});

describe('a full treasury', () => {
  it('says what tonight loses and what to buy instead', () => {
    for (const me of MAJOR_POWERS) {
      const session = rich(me, 3);
      session.game.track = { ...session.game.track!, income: { ...session.game.track?.income, [me]: 40 } };
      expect(moneyLost(session.game)).toBe(40);
      const spill = spillOf(session, null)!;
      expect(spill).toMatchObject({ short: 'Loses 40 economy', text: '40 economy is lost tonight', use: bestUse(session.game) });
      expect(spill.use).toMatch(/\d+ economy/);
      session.game.factions[me].resources.economicOutput = 200;
      expect(spillOf(session, null)).toBeNull();
    }
  });

  it('is told after the turn, once and in numbers that the turn really lost', () => {
    const session = rich('usa', 3);
    const { session: after, events } = runCommand(session, { type: 'end_turn' });
    const line = lostLine(after, events);
    const income = events.find(e => e.kind === 'income')!;
    if (income.kind !== 'income') throw new Error('no income');
    expect(income.data.wasted).toBeGreaterThan(0);
    expect(line).toContain(`${income.data.wasted} economy lost`);
    expect(lostLine(after, events.filter(e => e.kind !== 'income'))).toBeNull();
  });
});
