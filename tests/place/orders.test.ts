import { describe, expect, it, vi } from 'vitest';
import { bestOrders, effectOf, listLine, zoneOrders } from '../../src/features/place/orders';
import { threatOf } from '../../src/features/place/threat';
import type { NextStep } from '../../src/game/nextStep';
import { landmarkSites } from '../../src/game/landmarks';
import { nextStepOf } from '../../src/game/nextStep';
import { createSession } from '../../src/game/session';
import type { GameCommand, GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 120_000 });

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const best = (session: GameSession, zoneId: string, step?: NextStep | null) =>
  bestOrders(session, zoneId, zoneOrders(session, zoneId).orders, step);
const change = (session: GameSession, edit: (game: GameSession['game']) => void): GameSession => {
  const game = structuredClone(session.game);
  edit(game);
  return { ...session, game };
};
const stepWith = (command: GameCommand, zoneId: string): NextStep => ({
  goal: 'points', declared: false, name: '', title: '', have: 0, need: 1, state: 'order', zones: [zoneId], order: { label: '', gain: '', ok: true, command, zoneId },
});

describe('which orders come first', () => {
  const usa = createSession('usa', 5);
  const free = Object.keys(usa.game.zones).find(id => zoneOrders(usa, id).orders.some(o => o.id === 'claim' && o.outlook.ok))!;

  it('a claim, where one can be made', () => {
    expect(best(usa, free)[0].id).toBe('claim');
  });

  it('fortifying, where an attack is coming', () => {
    const session = change(usa, game => {
      game.attackPlans = [{ by: 'russia', zoneId: 'alaska', turn: game.turn + 1, calmBelow: -1000 }];
    });
    expect(best(usa, 'alaska')[0].id).toBe('extract');
    expect(best(session, 'alaska')[0].id).toBe('fortify');
    expect(threatOf(session.game, 'alaska')).toMatchObject({ kind: 'attack', by: 'russia', tone: 'bad' });
  });

  it('an answer, where a rival is winning the people over, even before the next step', () => {
    const session = change(usa, game => {
      game.campaigns = [{ zoneId: 'alaska', by: 'china', against: 'usa', support: 45, startedTurn: game.turn, lastTurn: game.turn }];
    });
    const step = stepWith({ type: 'zone_action', actionId: 'explore', zoneId: 'alaska' }, 'alaska');
    expect(best(session, 'alaska', step).map(o => o.id)).toEqual(['answer_campaign', 'explore']);
    expect(threatOf(session.game, 'alaska')).toMatchObject({ kind: 'campaign', by: 'china', support: 45, tone: 'bad' });
  });

  it('the order of the next step, before a claim and before what pays best', () => {
    expect(best(usa, free, stepWith({ type: 'zone_action', actionId: 'explore', zoneId: free }, free))[0].id).toBe('explore');
    expect(best(usa, 'alaska', stepWith({ type: 'zone_action', actionId: 'fortify', zoneId: 'alaska' }, 'alaska'))[0].id).toBe('fortify');
    // A step for somewhere else says nothing about this zone.
    expect(best(usa, 'alaska', stepWith({ type: 'zone_action', actionId: 'fortify', zoneId: free }, free))[0].id).toBe('extract');
  });

  it('a landmark in a zone of your own, when it can be paid for and nobody is after the zone', () => {
    const rich = change(usa, game => {
      game.turn = 6;
      game.factions.usa.resources.economicOutput = 200;
    });
    const [site] = landmarkSites(rich.game, 'usa');
    expect(best(rich, site)[0]).toMatchObject({ id: 'landmark', name: 'Build landmark', icon: 'landmark' });
    expect(effectOf(rich, best(rich, site)[0], site)).toBe('+14 points');
    const poor = change(rich, game => { game.factions.usa.resources.economicOutput = 10; });
    expect(best(poor, site).map(o => o.id)).not.toContain('landmark');
    const early = change(rich, game => { game.turn = 3; });
    expect(zoneOrders(early, site).orders.map(o => o.id)).not.toContain('landmark');
    const attacked = change(rich, game => { game.attackPlans = [{ by: 'russia', zoneId: site, turn: game.turn + 1, calmBelow: -1000 }]; });
    expect(best(attacked, site)[0].id).toBe('fortify');
  });

  it('never one that cannot be given while another can, for every power through a match', () => {
    for (const power of POWERS) for (const turn of [1, 6, 13]) {
      const { session } = playMatch(power, 11, 'competent', { untilTurn: turn });
      const step = nextStepOf(session);
      for (const id of Object.keys(session.game.zones)) {
        const { orders } = zoneOrders(session, id);
        const first = bestOrders(session, id, orders, step);
        expect(first.length, id).toBeGreaterThan(0);
        expect(first.length).toBeLessThanOrEqual(2);
        if (orders.some(o => o.outlook.ok)) expect(first.every(o => o.outlook.ok), id).toBe(true);
        first.forEach(order => {
          expect(effectOf(session, order, id)).not.toMatch(/NaN|undefined/);
          expect(effectOf(session, order, id).split(' ').length).toBeLessThanOrEqual(5);
          if (order.outlook.ok) expect(listLine(session, order, id)).not.toMatch(/NaN|undefined/);
        });
        const threat = threatOf(session.game, id);
        expect(threat.text.split(' ').length, threat.text).toBeLessThanOrEqual(8);
      }
    }
  });
});
