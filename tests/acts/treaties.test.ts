import { describe, expect, it } from 'vitest';
import { checkPolicy, nextTreaty } from '../../src/game/actions';
import { runCommand } from '../../src/game/commands';
import { closeOpportunities } from '../../src/game/opportunities';
import { apOf } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { newTreaties } from '../../src/game/state';
import { askPlayer } from '../../src/game/stories';
import { at, offersOf, take } from './helpers';

/** China, able to ask the USA on turn 9. The question is answered on turn 10. */
const asked = (): GameSession => {
  const s = at(9);
  Object.assign(s.game.factions.china.resources, { influencePoints: 100, economicOutput: 100, legitimacy: 80 });
  expect(askPlayer(s.game, 'china')).toBe(true);
  s.game.eventQueue = [];
  s.game.turn = 10;
  return s;
};
const influence = (s: GameSession): number => s.game.factions.china.resources.influencePoints;

describe('a treaty that a rival proposes (ISS-151)', () => {
  it('is paid for by the rival and asked once', () => {
    const s = at(9);
    Object.assign(s.game.factions.china.resources, { influencePoints: 100, legitimacy: 80 });
    const ap = apOf(s.game, 'china');
    expect(askPlayer(s.game, 'china')).toBe(true);
    expect(influence(s)).toBe(70);
    expect(apOf(s.game, 'china')).toBe(ap - 1);
    expect(checkPolicy(s.game, 'china', 'propose_treaty', 'usa').ok).toBe(false);
    const before = structuredClone(s.game);
    expect(askPlayer(s.game, 'china')).toBe(false);
    expect(s.game).toEqual(before);
  });

  it('signs the treaty the dice would have signed, for goals and reputation too', () => {
    const s = asked();
    const treaty = nextTreaty(s.game, 'china', 'usa')!;
    const ap = apOf(s.game, 'usa');
    const { session, events } = take(s, offersOf(s, 'treaty')[0], 'sign');
    expect(newTreaties(session.game, 'usa')).toBe(newTreaties(s.game, 'usa') + 1);
    expect(session.game.relations.find(r => r.factions.includes('china') && r.factions.includes('usa'))!.treaties).toContain(treaty);
    expect(events.find(e => e.kind === 'policy')).toMatchObject({ actor: 'usa', target: 'china', data: { actionId: 'propose_treaty', accepted: true } });
    expect(session.game.playerReputation!.peaceTreatiesSigned).toBe(s.game.playerReputation!.peaceTreatiesSigned + 1);
    expect(influence(session)).toBe(70);
    expect(apOf(session.game, 'usa')).toBe(ap);
  });

  it('gives the influence back when it is refused, or left alone', () => {
    const s = asked();
    const { session, events } = take(s, offersOf(s, 'treaty')[0], 'refuse');
    expect(influence(session)).toBe(100);
    expect(newTreaties(session.game, 'usa')).toBe(newTreaties(s.game, 'usa'));
    expect(events.some(e => e.kind === 'policy')).toBe(false);
    const quiet = asked();
    closeOpportunities(quiet.game);
    expect(offersOf(quiet, 'treaty')).toEqual([]);
    expect(influence(quiet)).toBe(100);
    expect(quiet.game.eventQueue![0]).toMatchObject({ kind: 'opportunity', data: { status: 'expired' } });
  });

  it('can be sold: signed with money, or not signed at all', () => {
    const ends = new Set<number>();
    for (let seed = 1; seed < 30; seed++) {
      const s = asked();
      s.game.rng = { seed, cursor: seed * 7919, nextId: 500 };
      const { session } = take(s, offersOf(s, 'treaty')[0], 'price');
      const signed = newTreaties(session.game, 'usa') - newTreaties(s.game, 'usa');
      expect(session.game.factions.usa.resources.economicOutput).toBe(signed ? 225 : 200);
      expect(influence(session)).toBe(signed ? 70 : 100);
      ends.add(signed);
    }
    expect([...ends].sort()).toEqual([0, 1]);
  });

  it('never leaves two questions from one rival on the desk', () => {
    const s = asked();
    s.game.usedThisTurn = [];
    s.game.actionPoints = {};
    expect(askPlayer(s.game, 'china')).toBe(true);
    expect(offersOf(s, 'treaty')).toHaveLength(1);
    expect(influence(s)).toBe(70);
    s.game.turn = 11;
    expect(offersOf(s, 'treaty')).toHaveLength(1);
  });

  it('cannot be asked when it could not be answered, or paid for', () => {
    const late = at(20);
    Object.assign(late.game.factions.china.resources, { influencePoints: 100, legitimacy: 80 });
    expect(askPlayer(late.game, 'china')).toBe(false);
    const poor = at(9);
    Object.assign(poor.game.factions.china.resources, { influencePoints: 5, legitimacy: 80 });
    expect(askPlayer(poor.game, 'china')).toBe(false);
  });

  it('goes away with a word when the treaty has been signed in another way', () => {
    const s = asked();
    const offer = offersOf(s, 'treaty')[0];
    s.game.relations.find(r => r.factions.includes('china') && r.factions.includes('usa'))!.treaties.push(nextTreaty(s.game, 'china', 'usa')!);
    const { session, events } = runCommand(s, { type: 'zone_action', actionId: 'extract', zoneId: 'alaska' });
    expect(offersOf(session, 'treaty')).toEqual([]);
    expect(events.find(e => e.kind === 'opportunity' && e.data.opportunityId === offer.id)!.text).toMatch(/already signed/);
  });
});
