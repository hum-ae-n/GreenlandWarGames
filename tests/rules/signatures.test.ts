import { describe, expect, it } from 'vitest';
import type { FactionId, GameState } from '../../src/types/game';
import { GAME_ACTIONS, checkPolicy, describePolicy, performPolicy, policiesOf, policyById, policyCost } from '../../src/game/actions';
import { zoneBaseIncome } from '../../src/game/economics';
import { GARRISON_BASE, buildPrice, checkOperation, performBuild, rangeFor } from '../../src/game/operations';
import { orderTension, treatyOdds } from '../../src/game/reputation';
import { RULES, apAllowance, apOf, refreshActionPoints } from '../../src/game/rules';
import { SIGNATURES, SIGNATURE_NUMBERS, WEAKNESS_NUMBERS, inForceUntil, readyOn } from '../../src/game/signatures';
import { getTensionBetween } from '../../src/game/state';
import type { Campaign } from '../../src/game/support';
import { SUPPORT } from '../../src/game/support';
import { resolveTurn } from '../../src/game/turns';
import { createSession } from '../../src/game/session';
import { addUnit, eventsOf, newGame } from '../military/helpers';

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const other = (id: FactionId): FactionId => (id === 'usa' ? 'russia' : 'usa');

const wealthy = (viewer: FactionId, actor: FactionId = viewer): GameState => {
  const state = newGame(viewer);
  Object.assign(state.factions[actor].resources, { economicOutput: 200, influencePoints: 100, legitimacy: 60, militaryReadiness: 50 });
  return state;
};

const campaign = (state: GameState, by: FactionId, against: FactionId, zoneId: string, support: number): Campaign => {
  const c = { zoneId, by, against, support, started: 1, lastTurn: 1 } as unknown as Campaign;
  state.campaigns = [...(state.campaigns ?? []), c];
  return c;
};

/** Something for each order to work on. */
const ready = (viewer: FactionId, actor: FactionId): GameState => {
  const state = wealthy(viewer, actor);
  campaign(state, 'china', 'russia', 'kara', 60);
  return state;
};

describe('one order for each power (ISS-126)', () => {
  it('has the agreed ids, shown first in their category and to nobody else', () => {
    expect(POWERS.map(id => SIGNATURES[id]!.order)).toEqual(['carrier_group', 'ice_convoy', 'silk_loan', 'green_standard']);
    POWERS.forEach(id => {
      const action = policyById(SIGNATURES[id]!.order)!;
      expect(action).toMatchObject({ only: id, name: SIGNATURES[id]!.orderName });
      const mine = policiesOf(id);
      expect(mine.find(a => a.category === action.category)).toBe(action);
      expect(mine.filter(a => a.only)).toEqual([action]);
    });
    expect(GAME_ACTIONS.filter(a => a.only)).toHaveLength(4);
  });

  // The same rules for the player and for a rival.
  it.each(POWERS.flatMap(actor => [[actor, actor], [actor, other(actor)]] as [FactionId, FactionId][]))(
    '%s gives it while %s is the player: price, wait and refusals', (actor, viewer) => {
      const state = ready(viewer, actor);
      const id = SIGNATURES[actor]!.order;
      const cost = policyCost(policyById(id)!);
      expect(cost.ap).toBe(1);
      const { economicOutput } = state.factions[actor].resources;
      const points = apOf(state, actor);
      expect(checkPolicy(state, actor, id)).toMatchObject({ ok: true, cost });
      POWERS.filter(f => f !== actor).forEach(f => expect(checkPolicy(state, f, id)).toMatchObject({ ok: false, reason: expect.stringMatching(/^Only /) }));
      performPolicy(state, actor, id);
      expect(apOf(state, actor)).toBe(points - 1);
      expect(state.factions[actor].resources.economicOutput).toBe(economicOutput - (cost.eo ?? 0));

      const again = 1 + SIGNATURE_NUMBERS.cooldown;
      expect(readyOn(state, actor)).toBe(again);
      state.turn = again - 1;
      expect(checkPolicy(state, actor, id).reason).toBe(`Ready again on turn ${again}.`);
      state.turn = again;
      refreshActionPoints(state);
      expect(checkPolicy(state, actor, id).reason).toBeUndefined();
    });

  it('carrier group: ships and aircraft reach one further, this turn and next, new ones too', () => {
    const state = wealthy('usa');
    const ship = addUnit(state, 'usa', 'surface_fleet', 'bering_us');
    const troops = addUnit(state, 'usa', 'ground_forces', 'alaska');
    const foreign = addUnit(state, 'russia', 'surface_fleet', 'kara');
    const [far, near, theirs] = [ship, troops, foreign].map(u => rangeFor(u, 'patrol'));
    performPolicy(state, 'usa', 'carrier_group');
    expect(state.factions.usa.resources.militaryReadiness).toBe(50 + SIGNATURE_NUMBERS.carrier.readiness);
    performBuild(state, 'usa', 'aircraft', 'alaska');
    expect(state.militaryUnits.at(-1)!.extraReach).toBe(1);
    expect([ship, troops, foreign].map(u => rangeFor(u, 'patrol'))).toEqual([far + 1, near, theirs]);
    const s = { ...createSession('usa', 1), game: state };
    resolveTurn(s);
    const now = () => state.militaryUnits.find(u => u.id === ship.id);
    expect(inForceUntil(state, 'usa')).toBe(2);
    expect(rangeFor(now()!, 'patrol')).toBe(far + 1);
    resolveTurn(s);
    expect(inForceUntil(state, 'usa')).toBeNull();
    expect(state.militaryUnits.some(u => u.extraReach)).toBe(false);
  });

  it('ice convoy: every campaign loses support, zones in danger gain troops, and each change is reported with its start', () => {
    const state = ready('russia', 'russia');
    campaign(state, 'usa', 'russia', 'laptev', 15);
    campaign(state, 'usa', 'canada', 'nwp_east', 50);
    performPolicy(state, 'russia', 'ice_convoy');
    const kara = 60 - SIGNATURE_NUMBERS.convoy.support;
    const left = (zoneId: string) => state.campaigns!.find(c => c.zoneId === zoneId)?.support;
    expect([left('kara'), left('laptev'), left('nwp_east')]).toEqual([kara, undefined, 50]);
    expect(eventsOf(state, 'support').map(e => [e.data.status, e.data.before, e.data.support])).toEqual([['answered', 60, kara], ['answered', 15, 0]]);
    expect(state.zones.kara.militaryPresence.russia).toBeGreaterThan(GARRISON_BASE);

    const calm = wealthy('russia');
    calm.militaryUnits = [];
    expect(checkPolicy(calm, 'russia', 'ice_convoy')).toMatchObject({ ok: false, reason: 'No campaign and no hostile unit is near your zones now.' });
  });

  it('silk loan: economy becomes influence, and running campaigns gain support', () => {
    const state = ready('china', 'china');
    campaign(state, 'china', 'canada', 'nwp_east', 95);
    performPolicy(state, 'china', 'silk_loan');
    const { resources } = state.factions.china;
    expect([resources.economicOutput, resources.influencePoints]).toEqual([110, 130]);
    expect(state.campaigns!.map(c => c.support)).toEqual([70, SUPPORT.needed]);
    expect(eventsOf(state, 'support').map(e => [e.data.status, e.data.before, e.data.support])).toEqual([['grew', 60, 70], ['grew', 95, 100]]);
  });

  it('green standard: the other great powers earn less from zones for 3 turns', () => {
    const state = wealthy('eu');
    state.zones.svalbard.controller = 'eu';
    const before = (['usa', 'russia', 'norway', 'eu'] as FactionId[]).map(f => zoneBaseIncome(state, f));
    performPolicy(state, 'eu', 'green_standard');
    expect(state.factions.eu.resources.legitimacy).toBe(60 + SIGNATURE_NUMBERS.standard.legitimacy);
    const after = () => (['usa', 'russia', 'norway', 'eu'] as FactionId[]).map(f => zoneBaseIncome(state, f));
    const cut = [before[0] * 0.85, before[1] * 0.85, before[2], before[3]];
    after().forEach((income, i) => expect(income).toBeCloseTo(cut[i]));
    state.turn += 2;
    after().forEach((income, i) => expect(income).toBeCloseTo(cut[i]));
    state.turn += 1;
    expect(after()).toEqual(before);
  });
});

describe('one weakness for each power', () => {
  it('USA: military orders add 20% more tension, talks do not', () => {
    const state = newGame('china');
    expect(orderTension(state, 'usa', 50, true)).toBe(60);
    expect(orderTension(state, 'usa', 50)).toBe(50);
    expect(orderTension(state, 'russia', 50, true)).toBe(50);
    expect(orderTension(state, 'usa', -15, true)).toBe(-15);
  });

  it('Russia: its treaty offers are 10 points less likely', () => {
    const state = newGame('usa');
    const odds = () => treatyOdds(state, 'russia', 'norway');
    Object.assign(getTensionBetween(state, 'russia', 'norway')!, { tensionLevel: 'competition', tensionValue: 50, treaties: [] });
    Object.assign(getTensionBetween(state, 'china', 'norway')!, { tensionLevel: 'competition', tensionValue: 50, treaties: [] });
    state.factions.china.resources.legitimacy = state.factions.russia.resources.legitimacy;
    expect(treatyOdds(state, 'china', 'norway').chance - odds().chance).toBe(WEAKNESS_NUMBERS.distrust);
    expect(odds().parts).toContainEqual({ label: 'Distrust of Russia', points: -10 });
  });

  it('China: units cost 20% more economy', () => {
    const state = newGame('usa');
    const price = (f: FactionId) => buildPrice(state, f, 'surface_fleet');
    expect(price('russia')).toBe(price('eu'));
    expect(price('china')).toBe(Math.round(price('eu') * 1.2));
  });

  it('EU: an invasion takes every action point of a full turn', () => {
    const state = wealthy('eu');
    state.militaryUnits = [];
    addUnit(state, 'eu', 'ground_forces', 'murmansk');
    addUnit(state, 'eu', 'aircraft', 'murmansk');
    const unitIds = state.militaryUnits.map(u => u.id);
    Object.assign(getTensionBetween(state, 'eu', 'russia')!, { tensionLevel: 'conflict', tensionValue: 50 });
    const check = () => checkOperation(state, 'eu', { operation: 'invasion', unitIds, zoneId: 'murmansk', target: 'russia' });
    const all = apAllowance(state, 'eu');
    expect(check()).toMatchObject({ ok: true, cost: { ap: Math.max(all, RULES.invasionAp) } });
    state.actionPoints = { ...state.actionPoints, eu: all - 1 };
    expect(check()).toMatchObject({ ok: false, reason: expect.stringMatching(/takes all \d+ action points of a turn, and you have \d+ left/) });
  });
});

describe('the words of an order', () => {
  it('show the tension this power would cause', () => {
    const state = newGame('usa');
    const action = policyById('show_of_force')!;
    expect(describePolicy(state, 'usa', action)).toContain('+10 tension');
    expect(describePolicy(state, 'russia', action)).toBe(action.description);
  });
});
