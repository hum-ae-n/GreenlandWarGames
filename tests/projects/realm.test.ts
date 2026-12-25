import { describe, expect, it } from 'vitest';
import { applyEconomicEffects } from '../../src/game/economics';
import { VENTURE, projectsOf, venturePrice } from '../../src/game/commands/projects';
import { MAJOR_FACTIONS, RULES, realmUpkeep } from '../../src/game/rules';
import { setZoneController } from '../../src/game/state';
import { checkZoneAction, relevantZoneActions, zoneActionCost } from '../../src/game/zoneActions';
import type { GameState } from '../../src/types/game';
import type { GameSession } from '../../src/game/session';
import { must, rich } from '../commands/helpers';

const economy = (s: GameSession): number => s.game.factions.usa.resources.economicOutput;

const investZones = (game: GameState): string[] =>
  Object.keys(game.zones).filter(id => relevantZoneActions(game, 'usa', id).includes('invest') && checkZoneAction(game, 'usa', 'invest', id).ok);

describe('joint ventures (ISS-232)', () => {
  it('each one still running makes the next one dearer, on the button and at the till', () => {
    let s = rich();
    const base = RULES.zoneActionCosts.invest.eo;
    for (let n = 0; n < 3; n++) {
      s = structuredClone(s);
      s.game.actionPoints = { ...s.game.actionPoints, usa: 3 };
      s.game.factions.usa.resources.economicOutput = 300;
      const zoneId = investZones(s.game)[0];
      const price = base + n * VENTURE.dearer;
      expect(zoneActionCost(s.game, 'usa', 'invest').eo).toBe(price);
      expect(checkZoneAction(s.game, 'usa', 'invest', zoneId).cost.eo).toBe(price);
      const after = must(s, { type: 'zone_action', actionId: 'invest', zoneId }).session;
      expect(300 - economy(after)).toBe(price);
      s = after;
    }
    expect(projectsOf(s.game, 'usa')).toHaveLength(3);
  });

  it('the fourth at once costs more than it pays, and the price falls again when one ends', () => {
    const { game } = rich();
    const pays = VENTURE.perTurn * VENTURE.turns;
    const price = (running: number): number => {
      game.projects = Array.from({ length: running }, (_, i) =>
        ({ id: `v${i}`, kind: 'venture' as const, name: 'Venture', owner: 'usa' as const, zoneId: 'svalbard', turnsLeft: 3, startedOnTurn: 1 }));
      return venturePrice(game, 'usa', RULES.zoneActionCosts.invest.eo);
    };
    expect(price(2)).toBeLessThan(pays);
    expect(price(3)).toBeGreaterThan(pays);
    expect(price(0)).toBe(RULES.zoneActionCosts.invest.eo);
  });
});

describe('a large realm (ISS-216)', () => {
  it('costs a great power economy each turn for every zone beyond the free ones', () => {
    const income = (extra: number): number => {
      const s = rich();
      Object.keys(s.game.zones).forEach(id => setZoneController(s.game, id, null));
      // Zones of one kind, without their own yield, so that only the upkeep differs.
      Object.values(s.game.zones).slice(0, RULES.realm.freeZones + extra).forEach(z => {
        z.resources = { oil: 0, gas: 0, minerals: 0, fish: 0, shipping: 0 };
        setZoneController(s.game, z.id, 'usa');
      });
      s.game.factions.usa.resources.economicOutput = 200;
      s.economy.tradeDeals = [];
      expect(realmUpkeep(s.game, 'usa')).toBe(extra * RULES.realm.upkeep);
      applyEconomicEffects(s.game, s.economy);
      return economy(s);
    };
    expect(income(2)).toBeLessThan(income(0));
  });

  it('is free for the small powers', () => {
    const { game } = rich();
    Object.keys(game.zones).forEach(id => setZoneController(game, id, 'norway'));
    expect(MAJOR_FACTIONS).not.toContain('norway');
    expect(realmUpkeep(game, 'norway')).toBe(0);
  });
});
