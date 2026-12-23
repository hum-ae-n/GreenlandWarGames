import { describe, expect, it } from 'vitest';
import { STANCE_IDS, battleOutlook, estimateBattle, fightBattle } from '../../src/game/military';
import type { BattleOutlook, BattleSetup, OperationStance, UnitType } from '../../src/game/military';
import { checkOperation, performOperation, previewOperation } from '../../src/game/operations';
import { seedRng } from '../../src/game/rng';
import { setZoneController } from '../../src/game/state';
import type { GameState } from '../../src/types/game';
import { addUnit, emptyGame, eventsOf } from './helpers';

interface Fight {
  attack: UnitType[];
  defend: UnitType[];
  garrison: number;
}

/** From a near certain win down to a long shot. */
const FIGHTS: Record<string, Fight> = {
  easy: { attack: ['ground_forces', 'surface_fleet', 'aircraft', 'submarine'], defend: ['icebreaker_combat'], garrison: 5 },
  good: { attack: ['ground_forces', 'surface_fleet', 'aircraft'], defend: ['surface_fleet'], garrison: 8 },
  even: { attack: ['ground_forces', 'surface_fleet', 'aircraft'], defend: ['surface_fleet', 'aircraft'], garrison: 11 },
  hard: { attack: ['ground_forces', 'surface_fleet', 'aircraft'], defend: ['ground_forces', 'surface_fleet'], garrison: 12 },
  hopeless: { attack: ['ground_forces', 'aircraft'], defend: ['ground_forces', 'surface_fleet'], garrison: 14 },
};

const setupOf = (fight: Fight, stance?: OperationStance, seed = 1): { state: GameState; setup: BattleSetup } => {
  const state = emptyGame();
  seedRng(state, seed);
  return {
    state,
    setup: {
      attacker: { units: fight.attack.map(t => addUnit(state, 'usa', t, 'high_arctic_east')), readiness: 80 },
      defender: { units: fight.defend.map(t => addUnit(state, 'russia', t, 'laptev')), readiness: 75, garrison: fight.garrison },
      zone: state.zones.laptev,
      stance,
    },
  };
};

const outlooks = (name: string): Record<OperationStance, BattleOutlook> => ({
  cautious: battleOutlook(setupOf(FIGHTS[name], 'cautious').setup),
  standard: battleOutlook(setupOf(FIGHTS[name], 'standard').setup),
  all_out: battleOutlook(setupOf(FIGHTS[name], 'all_out').setup),
});

const invasion = (seed: number): { state: GameState; unitIds: string[] } => {
  const state = emptyGame('usa', seed);
  setZoneController(state, 'high_arctic_east', 'usa');
  addUnit(state, 'russia', 'surface_fleet', 'laptev', { id: 'defender' });
  const types: UnitType[] = ['ground_forces', 'surface_fleet', 'aircraft'];
  return { state, unitIds: types.map((t, i) => addUnit(state, 'usa', t, 'high_arctic_east', { id: `a${i}` }).id) };
};

describe('stances (ISS-102)', () => {
  it('keep the promise of the shown odds and losses over 1,000 battles each', () => {
    const shown: number[] = [];
    Object.entries(FIGHTS).forEach(([name, fight], index) => STANCE_IDS.forEach(stance => {
      const { state, setup } = setupOf(fight, stance, 500 + index);
      const { odds } = estimateBattle(setup);
      const promised = battleOutlook(setup);
      expect(promised.odds).toBe(odds);
      const strength = setup.attacker.units.length * 100;
      let wins = 0;
      let lost = 0;
      for (let i = 0; i < 1000; i++) {
        const result = fightBattle(state, setup);
        if (result.success) wins++;
        lost += result.damage.filter(d => d.unit.owner === 'usa').reduce((sum, d) => sum + d.amount, 0);
      }
      shown.push(odds);
      expect(Math.abs(wins / 10 - odds), `${name} ${stance}: shown ${odds}, real ${wins / 10}`).toBeLessThanOrEqual(5);
      expect(Math.abs((100 * lost) / 1000 / strength - promised.attackerLoss), `${name} ${stance} losses`).toBeLessThanOrEqual(2);
    }));
    expect(Math.min(...shown)).toBeLessThan(20);
    expect(Math.max(...shown)).toBeGreaterThan(95);
  }, 30000);

  it('trade odds against losses in every fight that is still open', () => {
    ['good', 'even', 'hard'].forEach(name => {
      const { cautious, standard, all_out } = outlooks(name);
      expect(cautious.odds, name).toBeLessThan(standard.odds);
      expect(standard.odds, name).toBeLessThan(all_out.odds);
      expect(cautious.attackerLoss, name).toBeLessThan(standard.attackerLoss * 0.75);
      expect(all_out.attackerLoss, name).toBeGreaterThan(standard.attackerLoss * 1.2);
    });
  });

  it('are never one right answer: the best one depends on the fight and on what the zone is worth', () => {
    /** The best stance when winning is worth this many percent of the force. */
    const best = (name: string, prize: number): OperationStance => {
      const all = outlooks(name);
      const value = (s: OperationStance): number => (all[s].odds / 100) * prize - all[s].attackerLoss;
      return [...STANCE_IDS].sort((a, b) => value(b) - value(a))[0];
    };
    const prizes = [20, 40, 60, 100, 200];
    expect(best('easy', 60)).toBe('cautious');
    expect(best('even', 100)).toBe('all_out');
    ['even', 'hard'].forEach(name =>
      expect(new Set(prizes.map(p => best(name, p))).size, name).toBeGreaterThan(1));
    // The same prize asks for different stances in different fights.
    expect(new Set(['easy', 'even', 'hard'].map(name => best(name, 60))).size).toBeGreaterThan(1);
    const everywhere = ['easy', 'good', 'even', 'hard'].flatMap(name => prizes.map(p => best(name, p)));
    expect(new Set(everywhere)).toEqual(new Set(STANCE_IDS));
  });

  it('fight a standard order exactly like one without a stance', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const plain = invasion(seed);
      const named = invasion(seed);
      const order = { operation: 'invasion' as const, zoneId: 'laptev' };
      performOperation(plain.state, 'usa', { ...order, unitIds: plain.unitIds });
      performOperation(named.state, 'usa', { ...order, unitIds: named.unitIds, stance: 'standard' });
      expect(named.state).toEqual(plain.state);
    }
  });

  it('leave all-out crews tired and say in the report how the force fought', () => {
    const run = (stance: OperationStance) => {
      const { state, unitIds } = invasion(3);
      performOperation(state, 'usa', { operation: 'invasion', zoneId: 'laptev', unitIds, stance });
      return { morale: state.militaryUnits[1].morale, report: eventsOf(state, 'battle')[0].data };
    };
    const hard = run('all_out');
    const normal = run('standard');
    expect(hard.report.stance).toBe('all_out');
    if (hard.report.success === normal.report.success) expect(hard.morale).toBe(normal.morale - 12);
    else expect(hard.morale).not.toBe(normal.morale);
  });

  it('show the same odds in the check, the preview and the report', () => {
    STANCE_IDS.forEach(stance => {
      const { state, unitIds } = invasion(5);
      const order = { operation: 'invasion' as const, zoneId: 'laptev', unitIds, stance };
      const { odds } = checkOperation(state, 'usa', order);
      expect(previewOperation(state, 'usa', order).odds).toBe(odds);
      performOperation(state, 'usa', order);
      expect(eventsOf(state, 'battle')[0].data.odds).toBe(odds);
    });
  });
});
