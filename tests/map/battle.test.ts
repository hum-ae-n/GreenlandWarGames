import { describe, expect, it } from 'vitest';
import { FORT, MOST_SHOWN, isNaval, lineUp, planBattle, stageScene, terrainOf } from '../../src/features/zone/battlePlan';
import type { BattlePlan, Scene, Terrain } from '../../src/features/zone/battlePlan';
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

const summer = { season: 'summer', iceExtent: 75 } as const;
const winter = { season: 'winter', iceExtent: 75 } as const;
const sceneOf = (b: BattleReport, terrain: Terrain = terrainOf(b.zoneId, summer)): Scene => {
  const attackers = lineUp(b, 'attacker');
  const defenders = lineUp(b, 'defender');
  return stageScene({
    w: 430, h: 215, terrain, attackers, defenders, plan: planBattle(b, attackers, defenders),
    operation: b.operation, stance: b.stance ?? 'standard', success: b.success, captured: b.captured,
  });
};

describe('the place of the battle', () => {
  it('is open water at sea, ice at the pole in winter and a coast in Greenland', () => {
    expect(terrainOf('norwegian_sea', summer).ground).toBe('water');
    expect(terrainOf('north_pole', winter).ground).toBe('pack');
    expect(terrainOf('greenland_south', summer).ground).toBe('coast');
    expect(terrainOf('norwegian_sea', winter).season).toBe('winter');
  });

  it('has more floes the more ice there is', () => {
    expect(terrainOf('north_pole', { season: 'winter', iceExtent: 80 }).ice).toBeGreaterThan(terrainOf('north_pole', { season: 'winter', iceExtent: 30 }).ice);
  });
});

describe('who is on stage', () => {
  it('matches the report: its units and no others, and the rest are counted', () => {
    fights.forEach(b => {
      const scene = sceneOf(b);
      (['attacker', 'defender'] as const).forEach(side => {
        const units = side === 'attacker' ? b.attackerUnits : b.defenderUnits;
        const shown = scene.shown.filter(f => f.side === side);
        expect(shown.length).toBeLessThanOrEqual(MOST_SHOWN);
        expect(shown.length + scene.hidden[side]).toBe(units.length);
        const left = [...units];
        shown.forEach(f => {
          expect(left).toContain(f.type);
          left.splice(left.indexOf(f.type), 1);
        });
      });
    });
  });

  it('keeps ships on water, in every kind of place and at every moment', () => {
    const places: Terrain[] = (['water', 'pack', 'coast'] as const).map(ground => ({ ...terrainOf('north_pole', summer), ground }));
    fights.forEach(b => places.forEach(terrain => {
      const scene = sceneOf(b, terrain);
      const { end } = planOf(b);
      scene.shown.filter(f => isNaval(f.type)).forEach(f => {
        for (let ms = 0; ms <= end + 400; ms += 200) {
          const { x, y, surface } = scene.poseAt(f, ms);
          if (surface === 'hole') expect(f.type).toBe('submarine');
          else expect(scene.isWater(x, y), `${f.type} on ${terrain.ground} at ${ms}`).toBe(true);
        }
      });
    }));
  });

  it('keeps vehicles off the water, unless something carries them', () => {
    const terrain: Terrain = { ...terrainOf('north_pole', summer), ground: 'water' };
    fights.forEach(b => {
      const scene = sceneOf(b, terrain);
      const { end } = planOf(b);
      scene.shown.filter(f => f.type === 'ground_forces' || f.type === 'missile_battery').forEach(f => {
        for (let ms = 900; ms <= end; ms += 200) {
          const { x, y, surface } = scene.poseAt(f, ms);
          if (surface === 'land') expect(scene.isWater(x, y), `${f.key} at ${ms}`).toBe(false);
        }
      });
    });
  });

  it('leaves both sides in the picture when it is over, wrecks included', () => {
    fights.forEach(b => {
      const scene = sceneOf(b);
      const { end } = planOf(b);
      scene.shown.forEach(f => {
        const { x, y } = scene.poseAt(f, end + 500);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(430);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(215);
      });
      const defended = b.defenderUnits.length > 0;
      expect(scene.shown.some(f => f.side === (b.success ? 'defender' : 'attacker')) || !defended).toBe(true);
    });
  });

  it('gives nothing away before the stamp: with the other result everybody stands in the same places', () => {
    fights.forEach(b => {
      const attackers = lineUp(b, 'attacker');
      const defenders = lineUp(b, 'defender');
      const plan = planBattle(b, attackers, defenders);
      const input = { w: 430, h: 215, terrain: terrainOf(b.zoneId, summer), attackers, defenders, plan, operation: b.operation, stance: 'standard' as const };
      const one = stageScene({ ...input, success: true, captured: true });
      const other = stageScene({ ...input, success: false, captured: false });
      for (let ms = 0; ms <= plan.stamp; ms += 150) one.shown.forEach(f => expect(one.poseAt(f, ms)).toEqual(other.poseAt(f, ms)));
    });
  });
});
