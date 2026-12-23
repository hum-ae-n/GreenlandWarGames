import { describe, expect, it } from 'vitest';
import { FORT, lineUp, planBattle } from '../../src/features/zone/battlePlan';
import type { BattlePlan } from '../../src/features/zone/battlePlan';
import type { BattleReport, GameEvt } from '../../src/game/events';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const fights: BattleReport[] = Array.from({ length: 12 }, (_, i) => playMatch(POWERS[i % 4], 300 + i, 'competent').events)
  .flat().filter((e): e is GameEvt<'battle'> => e.kind === 'battle').map(e => e.data);
const planOf = (b: BattleReport): BattlePlan => planBattle(b, lineUp(b, 'attacker'), lineUp(b, 'defender'));

describe('the battle scene', () => {
  it('has real battles of several kinds to go by', () => {
    expect(fights.length).toBeGreaterThan(20);
    expect(new Set(fights.map(b => b.operation)).size).toBeGreaterThan(1);
  });

  it('takes four to six seconds, a surprise included', () => {
    fights.forEach(b => {
      const { end } = planOf(b);
      expect(end).toBeGreaterThanOrEqual(4000);
      expect(end).toBeLessThanOrEqual(6000);
    });
  });

  it('lets every hit fall on a unit that lost strength, and the hits add up to the loss', () => {
    fights.forEach(b => {
      const { shots, stamp } = planOf(b);
      const units = [...lineUp(b, 'attacker'), ...lineUp(b, 'defender')];
      units.forEach(u => {
        const hits = shots.filter(s => s.to === u.key);
        const total = hits.reduce((sum, s) => sum + s.amount, 0);
        expect(total).toBe(!u.loss ? 0 : u.loss.destroyed ? 100 : u.loss.damage);
        // Friendly fire or not, a hit comes from the other side.
        hits.forEach(s => expect(s.side).not.toBe(u.side));
        if (u.loss) expect(hits.filter(s => s.big)).toHaveLength(1);
      });
      shots.forEach(s => {
        expect(s.land).toBeLessThan(stamp);
        if (s.to && s.to !== FORT) expect(units.some(u => u.key === s.to)).toBe(true);
      });
    });
  });

  it('gives the winner the last word and nobody fires during a surprise', () => {
    fights.forEach(b => {
      const { volleys, shots, surprise } = planOf(b);
      expect(volleys[volleys.length - 1].side).toBe(b.success ? 'attacker' : 'defender');
      if (surprise) expect(shots.some(s => s.at > surprise.at + 250 && s.at < surprise.at + 800)).toBe(false);
    });
  });
});
