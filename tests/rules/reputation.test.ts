import { describe, expect, it } from 'vitest';
import { checkPolicy, policyById, policyCost } from '../../src/game/actions';
import { OPERATION_SPECS, readinessNote, readinessPercent } from '../../src/game/military';
import { diplomacyPrice, orderTension, tensionPremium, treatyOdds } from '../../src/game/reputation';
import { emptyGame } from '../military/helpers';

describe('reputation (ISS-056, ISS-083)', () => {
  it('changes nothing at the start of a match, apart from treaties', () => {
    const state = emptyGame('russia');
    expect(diplomacyPrice(state, 'russia')).toBe(0);
    expect(tensionPremium(state, 'russia', true)).toBe(0);
  });

  it('sets the influence price of diplomatic orders, up to 20% each way', () => {
    const state = emptyGame('china');
    const treaty = policyById('propose_treaty')!;
    const usual = policyCost(treaty).ip!;
    const paid = (diplomacy: number) => {
      state.playerReputation!.diplomacy = diplomacy;
      return checkPolicy(state, 'china', 'propose_treaty', 'norway').cost.ip;
    };
    expect([paid(100), paid(60), paid(0)]).toEqual([Math.round(usual * 0.8), usual, Math.round(usual * 1.2)]);
    expect(policyCost(treaty, state, 'usa').ip).toBe(usual);
  });

  it('makes the orders of a warlike power add more tension, and those of a peaceful one less', () => {
    const state = emptyGame('china');
    const { tensionCost } = OPERATION_SPECS.invasion;
    state.playerReputation!.militarism = 100;
    expect(orderTension(state, 'china', tensionCost, true)).toBe(Math.round(tensionCost * 1.2));
    state.playerReputation!.militarism = 0;
    expect(orderTension(state, 'china', tensionCost)).toBe(Math.round(tensionCost * 0.8));
    expect(orderTension(state, 'russia', tensionCost)).toBe(tensionCost);
  });

  it('names what moves the odds of a treaty', () => {
    const state = emptyGame('usa');
    const before = treatyOdds(state, 'usa', 'norway');
    state.playerReputation!.treatiesBroken = 2;
    const after = treatyOdds(state, 'usa', 'norway');
    expect(after.chance).toBeLessThan(before.chance);
    expect(after.parts).toContainEqual({ label: 'Broken agreements', points: -30 });
  });
});

describe('readiness (ISS-212)', () => {
  it('is said as the strength units fight at', () => {
    const state = emptyGame('usa');
    state.factions.usa.resources.militaryReadiness = 40;
    expect(readinessNote(state, 'usa')).toBe('Readiness 40%: your units fight at 98% strength.');
    expect([0, 50, 100].map(readinessPercent)).toEqual([90, 100, 110]);
  });
});
