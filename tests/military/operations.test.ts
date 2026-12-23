import { describe, expect, it } from 'vitest';
import { ZONES } from '../../src/data/zones';
import { areAdjacent, neighborsOf, pathBetween, zoneDistance } from '../../src/game/adjacency';
import { OPERATION_SPECS, UNIT_SPECS, fightBattle, estimateBattle, generateStartingUnits } from '../../src/game/military';
import type { BattleSetup, UnitType } from '../../src/game/military';
import {
  blockadeAt, blockadeDrain, checkBuild, checkMove, checkOperation, legalTargetZones, performBuild, performMove,
  performOperation, suggestForce, tickMilitary, unitsAt,
} from '../../src/game/operations';
import { seedRng } from '../../src/game/rng';
import { RULES, apOf } from '../../src/game/rules';
import { getTensionBetween, setZoneController } from '../../src/game/state';
import { runCommand } from '../../src/game/commands';
import { createSession } from '../../src/game/session';
import type { FactionId, GameState } from '../../src/types/game';
import { addUnit, emptyGame, eventsOf, newGame, nextTurn } from './helpers';

const heat = (state: GameState, a: FactionId, b: FactionId): number => {
  const r = getTensionBetween(state, a, b)!;
  return ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'].indexOf(r.tensionLevel) * 100 + r.tensionValue;
};

/** An overwhelming force next to Laptev Sea, which Russia holds with its garrison only. */
const invasionReady = (seed = 1): { state: GameState; unitIds: string[] } => {
  const state = emptyGame('usa', seed);
  setZoneController(state, 'high_arctic_east', 'usa');
  const types: UnitType[] = ['ground_forces', 'surface_fleet', 'aircraft', 'submarine'];
  const unitIds = types.map(t => addUnit(state, 'usa', t, 'high_arctic_east').id);
  return { state, unitIds };
};

const winInvasion = (): GameState => {
  for (let seed = 1; seed < 50; seed++) {
    const { state, unitIds } = invasionReady(seed);
    performOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'laptev' });
    if (state.zones.laptev.controller === 'usa') return state;
  }
  throw new Error('no seed won an overwhelming invasion');
};

describe('adjacency (ISS-042)', () => {
  const ids = Object.keys(ZONES);

  it('gives every zone a neighbour and connects the whole map', () => {
    ids.forEach(id => {
      expect(neighborsOf(id).length, id).toBeGreaterThan(0);
      ids.forEach(other => expect(zoneDistance(id, other), `${id} to ${other}`).toBeLessThan(Infinity));
    });
  });

  it('is symmetric and only names real zones', () => {
    ids.forEach(id => neighborsOf(id).forEach(n => {
      expect(ZONES[n]).toBeDefined();
      expect(areAdjacent(n, id)).toBe(true);
    }));
  });

  it('returns a shortest path with both ends', () => {
    ids.forEach(a => ids.forEach(b => {
      const path = pathBetween(a, b);
      expect(path[0]).toBe(a);
      expect(path[path.length - 1]).toBe(b);
      expect(path.length).toBe(zoneDistance(a, b) + 1);
      path.slice(1).forEach((step, i) => expect(areAdjacent(path[i], step)).toBe(true));
    }));
    expect(pathBetween('alaska', 'nowhere')).toEqual([]);
  });
});

describe('units and range (ISS-031)', () => {
  it('refuses a target out of range and says how far it is', () => {
    const state = emptyGame();
    const ground = addUnit(state, 'usa', 'ground_forces', 'alaska');
    const fleet = addUnit(state, 'usa', 'surface_fleet', 'alaska');
    const check = checkOperation(state, 'usa', { operation: 'invasion', unitIds: [ground.id, fleet.id], zoneId: 'murmansk' });
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('zones away');
  });

  it('lets a missile battery strike three zones away but never move', () => {
    const state = emptyGame('russia');
    const battery = addUnit(state, 'russia', 'missile_battery', 'kara');
    expect(zoneDistance('kara', 'norwegian_sea')).toBeLessThanOrEqual(3);
    expect(checkOperation(state, 'russia', { operation: 'strike', unitIds: [battery.id], zoneId: 'norwegian_sea' }).ok).toBe(true);
    expect(checkMove(state, 'russia', [battery.id], 'laptev').reason).toContain('cannot move');
  });

  it('lets a unit act once per turn, by moving or fighting', () => {
    const state = emptyGame();
    const wing = addUnit(state, 'usa', 'aircraft', 'alaska');
    performMove(state, 'usa', [wing.id], 'beaufort_us');
    expect(checkMove(state, 'usa', [wing.id], 'alaska').reason).toContain('already acted');
    expect(checkOperation(state, 'usa', { operation: 'strike', unitIds: [wing.id], zoneId: 'chukchi_ru' }).reason).toContain('already acted');
    tickMilitary(state);
    nextTurn(state);
    expect(checkOperation(state, 'usa', { operation: 'strike', unitIds: [wing.id], zoneId: 'chukchi_ru' }).ok).toBe(true);
  });

  it('moves a group for one action point along a real path', () => {
    const state = emptyGame();
    const a = addUnit(state, 'usa', 'aircraft', 'alaska');
    const b = addUnit(state, 'usa', 'surface_fleet', 'alaska');
    performMove(state, 'usa', [a.id, b.id], 'beaufort_us');
    expect(apOf(state, 'usa')).toBe(RULES.actionPoints - RULES.moveAp);
    const moves = eventsOf(state, 'move');
    expect(moves).toHaveLength(2);
    moves.forEach(m => expect(m.data.path).toEqual(['alaska', 'beaufort_us']));
  });

  it('keeps units out of foreign zones without a treaty', () => {
    const state = emptyGame();
    const fleet = addUnit(state, 'usa', 'surface_fleet', 'alaska');
    expect(checkMove(state, 'usa', [fleet.id], 'chukchi_ru').ok).toBe(false);
    expect(checkMove(state, 'usa', [fleet.id], 'nwp_west').ok).toBe(true);
  });

  it('refuses blocked zones', () => {
    const { state, unitIds } = invasionReady();
    state.blockedZones = { laptev: 1 };
    expect(checkOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'laptev' }).reason).toContain('Weather');
    state.blockedZones = { north_pole: 1 };
    expect(checkMove(state, 'usa', unitIds, 'north_pole').ok).toBe(false);
  });
});

describe('targets (ISS-029, ISS-030)', () => {
  it('refuses a faction that has nothing in the zone', () => {
    const { state, unitIds } = invasionReady();
    const check = checkOperation(state, 'usa', { operation: 'strike', unitIds: [unitIds[2]], zoneId: 'laptev', target: 'china' });
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('has nothing in');
    expect(checkOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'north_pole' }).reason).toContain('Claim it instead');
  });

  it('lets minor powers be targeted', () => {
    const state = emptyGame('russia');
    const ground = addUnit(state, 'russia', 'ground_forces', 'kara');
    const fleet = addUnit(state, 'russia', 'surface_fleet', 'kara');
    expect(checkOperation(state, 'russia', { operation: 'invasion', unitIds: [ground.id, fleet.id], zoneId: 'barents_no' }).ok).toBe(true);
  });

  it('refuses an attacker\'s use of someone else\'s units', () => {
    const { state } = invasionReady();
    const foreign = addUnit(state, 'china', 'aircraft', 'high_arctic_east');
    expect(checkOperation(state, 'usa', { operation: 'strike', unitIds: [foreign.id], zoneId: 'laptev' }).ok).toBe(false);
  });

  it('only lists zones that hold a legal target', () => {
    const state = newGame();
    const zones = legalTargetZones(state, 'usa');
    expect(zones.length).toBeGreaterThan(0);
    zones.forEach(id => expect(
      state.zones[id].controller !== null || unitsAt(state, id).some(u => u.owner !== 'usa'), id).toBe(true));
  });
});

describe('invasion (ISS-025, ISS-038, ISS-092)', () => {
  it('needs ground forces', () => {
    const { state, unitIds } = invasionReady();
    const check = checkOperation(state, 'usa', { operation: 'invasion', unitIds: unitIds.slice(1), zoneId: 'laptev' });
    expect(check.reason).toContain('Ground Forces');
  });

  it('updates the zone, both zone lists, the garrison and the units together', () => {
    const state = winInvasion();
    expect(state.zones.laptev.controller).toBe('usa');
    expect(state.factions.usa.controlledZones).toContain('laptev');
    expect(state.factions.russia.controlledZones).not.toContain('laptev');
    expect(state.zones.laptev.militaryPresence.russia).toBe(0);
    expect(state.zones.laptev.militaryPresence.usa).toBeGreaterThan(0);
    expect(unitsAt(state, 'laptev', 'usa').length).toBeGreaterThan(0);
    const kinds = state.eventQueue!.map(e => e.kind).filter(k => k === 'battle' || k === 'capture');
    expect(kinds).toEqual(['battle', 'capture']);
    expect(eventsOf(state, 'capture')[0].data).toEqual({ previousOwner: 'russia', fromZoneId: 'high_arctic_east' });
  });

  it('pushes surviving defenders to a neighbouring friendly zone', () => {
    let checked = 0;
    for (let seed = 1; seed < 40; seed++) {
      const { state, unitIds } = invasionReady(seed);
      const defender = addUnit(state, 'russia', 'icebreaker_combat', 'laptev');
      performOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'laptev' });
      if (state.zones.laptev.controller !== 'usa' || defender.status === 'destroyed') continue;
      checked++;
      expect(areAdjacent(defender.location, 'laptev')).toBe(true);
      expect(state.zones[defender.location].controller).toBe('russia');
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('is possible on turn 1 for a power with forces on a border, and not a free win', () => {
    const state = newGame();
    const unitIds = suggestForce(state, 'usa', 'invasion', 'chukchi_ru');
    const check = checkOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'chukchi_ru' });
    expect(check.ok).toBe(true);
    const pair = checkOperation(state, 'usa', {
      operation: 'invasion', zoneId: 'chukchi_ru',
      unitIds: state.militaryUnits.filter(u => u.owner === 'usa' && u.location === 'alaska' && u.type !== 'aircraft').map(u => u.id),
    });
    expect(pair.odds).toBeGreaterThan(20);
    expect(pair.odds).toBeLessThan(90);
  });

  it('works through the player\'s command and leaves the old session alone', () => {
    const session = createSession('usa', 5);
    const unitIds = suggestForce(session.game, 'usa', 'invasion', 'chukchi_ru');
    const result = runCommand(session, { type: 'operation', operation: 'invasion', unitIds, zoneId: 'chukchi_ru' });
    expect(result.ok).toBe(true);
    expect(result.events.some(e => e.kind === 'battle')).toBe(true);
    expect(session.game.zones.chukchi_ru.controller).toBe('russia');
    expect(session.game.militaryUnits.every(u => !u.acted)).toBe(true);
  });
});

describe('charges (ISS-032, ISS-033)', () => {
  it('charges exactly the legitimacy, points and tension shown', () => {
    const { state, unitIds } = invasionReady();
    const order = { operation: 'invasion' as const, unitIds, zoneId: 'laptev' };
    const check = checkOperation(state, 'usa', order);
    const legitimacy = state.factions.usa.resources.legitimacy;
    const before = Object.fromEntries(check.tension.map(t => [t.faction, heat(state, 'usa', t.faction)]));
    expect(check.cost).toEqual({ ap: 2, legitimacy: OPERATION_SPECS.invasion.legitimacyCost });
    performOperation(state, 'usa', order);
    const report = eventsOf(state, 'battle')[0].data;
    expect(apOf(state, 'usa')).toBe(1);
    expect(state.factions.usa.resources.legitimacy).toBe(legitimacy - check.cost.legitimacy!);
    expect(report.legitimacyCost).toBe(check.cost.legitimacy);
    expect(report.tensionChange).toBe(check.tension[0].amount);
    expect(report.odds).toBe(check.odds);
    check.tension.forEach(t => expect(heat(state, 'usa', t.faction)).toBeGreaterThan(before[t.faction]));
  });

  it('refuses an order the legitimacy does not cover', () => {
    const { state, unitIds } = invasionReady();
    state.factions.usa.resources.legitimacy = 5;
    expect(checkOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'laptev' }).reason).toContain('legitimacy');
  });

  it('checks both costs, the points and the zone before building', () => {
    const state = newGame();
    const res = state.factions.usa.resources;
    expect(checkBuild(state, 'usa', 'submarine', 'alaska').ok).toBe(true);
    res.influencePoints = 5;
    expect(checkBuild(state, 'usa', 'submarine', 'alaska').reason).toContain('influence');
    res.influencePoints = 100;
    res.economicOutput = 5;
    expect(checkBuild(state, 'usa', 'submarine', 'alaska').reason).toContain('economy');
    res.economicOutput = 200;
    state.actionPoints = { usa: 0 };
    expect(checkBuild(state, 'usa', 'submarine', 'alaska').ok).toBe(false);
    state.actionPoints = {};
    expect(checkBuild(state, 'usa', 'submarine', 'kara').ok).toBe(false);
    performBuild(state, 'usa', 'submarine', 'alaska');
    expect(res.economicOutput).toBe(200 - UNIT_SPECS.submarine.costEO);
    expect(res.influencePoints).toBe(100 - UNIT_SPECS.submarine.costIP);
    expect(state.militaryUnits[state.militaryUnits.length - 1].acted).toBe(true);
  });

  it('lets China and the EU build once they hold a zone', () => {
    (['china', 'eu'] as const).forEach(faction => {
      const state = newGame(faction);
      expect(checkBuild(state, faction, 'ground_forces', 'lomonosov_ridge').ok).toBe(false);
      setZoneController(state, 'lomonosov_ridge', faction);
      expect(checkBuild(state, faction, 'ground_forces', 'lomonosov_ridge').ok).toBe(true);
    });
  });

  it('tears up a treaty when a partner is attacked, and warns first', () => {
    const state = emptyGame();
    const wing = addUnit(state, 'usa', 'aircraft', 'alaska');
    const order = { operation: 'strike' as const, unitIds: [wing.id], zoneId: 'nwp_west' };
    expect(checkOperation(state, 'usa', order).warnings[0]).toContain('treaty');
    performOperation(state, 'usa', order);
    expect(getTensionBetween(state, 'usa', 'canada')!.treaties).toEqual([]);
  });
});

describe('garrisons and odds (ISS-144, ISS-066, ISS-035)', () => {
  it('counts the garrison, so an empty zone is not free and fortifying helps', () => {
    const { state, unitIds } = invasionReady();
    const order = { operation: 'invasion' as const, unitIds: unitIds.slice(0, 2), zoneId: 'laptev' };
    const normal = checkOperation(state, 'usa', order);
    state.zones.laptev.militaryPresence.russia = 14;
    const fortified = checkOperation(state, 'usa', order);
    expect(normal.odds).toBeLessThan(95);
    expect(fortified.odds).toBeLessThan(normal.odds - 8);
    expect(normal.factors.join()).toContain('Garrison');
    [normal, fortified].forEach(c => {
      expect(c.factors.length).toBeGreaterThanOrEqual(2);
      expect(c.factors.length).toBeLessThanOrEqual(4);
    });
  });

  it('estimates without touching the match', () => {
    const { state, unitIds } = invasionReady();
    const before = JSON.stringify(state);
    checkOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'laptev' });
    legalTargetZones(state, 'usa');
    expect(JSON.stringify(state)).toBe(before);
  });

  it('shows odds that 1,000 battles bear out within 5 points', () => {
    const matchups: { attack: UnitType[]; defend: UnitType[]; garrison: number; zone: string; dug?: boolean; tired?: number }[] = [
      { attack: ['ground_forces', 'surface_fleet'], defend: [], garrison: 10, zone: 'laptev' },
      { attack: ['ground_forces', 'surface_fleet'], defend: [], garrison: 14, zone: 'alaska' },
      { attack: ['ground_forces', 'surface_fleet', 'aircraft'], defend: ['surface_fleet'], garrison: 10, zone: 'kara' },
      { attack: ['aircraft', 'submarine'], defend: ['ground_forces', 'aircraft'], garrison: 10, zone: 'murmansk', dug: true },
      { attack: ['surface_fleet', 'submarine'], defend: ['surface_fleet', 'icebreaker_combat'], garrison: 0, zone: 'kara', tired: 60 },
      { attack: ['aircraft'], defend: ['ground_forces'], garrison: 4, zone: 'svalbard' },
      { attack: ['ground_forces', 'aircraft', 'missile_battery', 'submarine'], defend: ['ground_forces', 'submarine'], garrison: 20, zone: 'alaska' },
    ];
    const seen: number[] = [];
    matchups.forEach((m, index) => {
      const state = emptyGame();
      seedRng(state, 1000 + index);
      const setup: BattleSetup = {
        attacker: { units: m.attack.map(t => addUnit(state, 'usa', t, 'alaska')), readiness: 85 },
        defender: {
          units: m.defend.map(t => addUnit(state, 'russia', t, m.zone, { entrenched: m.dug, strength: m.tired ?? 100 })),
          readiness: 70, garrison: m.garrison,
        },
        zone: state.zones[m.zone],
      };
      const { odds } = estimateBattle(setup);
      let wins = 0;
      for (let i = 0; i < 1000; i++) if (fightBattle(state, setup).success) wins++;
      seen.push(odds);
      expect(Math.abs(wins / 10 - odds), `matchup ${index}: shown ${odds}, real ${wins / 10}`).toBeLessThanOrEqual(5);
    });
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(40);
  });

  it('reports the owner of every loss, names the zone and carries surprises', () => {
    let surprises = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { state, unitIds } = invasionReady(seed);
      addUnit(state, 'russia', 'surface_fleet', 'laptev');
      performOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'laptev' });
      const { data } = eventsOf(state, 'battle')[0];
      expect(data.description).toContain('Laptev Sea');
      data.losses.forEach(loss => {
        const unit = state.militaryUnits.find(u => u.id === loss.unitId)!;
        expect(loss.owner).toBe(unit.owner);
        expect(loss.destroyed).toBe(unit.status === 'destroyed');
        expect(Number.isInteger(loss.damage)).toBe(true);
      });
      if (data.surprise) surprises++;
    }
    expect(surprises).toBeGreaterThan(5);
  });

  it('never leaves fractional or negative strength', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { state, unitIds } = invasionReady(seed);
      addUnit(state, 'russia', 'aircraft', 'laptev', { strength: 12 });
      performOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'laptev' });
      tickMilitary(state);
      state.militaryUnits.forEach(u => {
        expect(Number.isInteger(u.strength)).toBe(true);
        expect(u.strength).toBeGreaterThanOrEqual(0);
        expect(u.strength === 0).toBe(u.status === 'destroyed');
      });
    }
  });
});

describe('first blood (ISS-034)', () => {
  it('comes from the player\'s wins only', () => {
    expect(winInvasion().unlockedAchievements).toContain('first_blood');
    for (let seed = 1; seed <= 30; seed++) {
      const { state, unitIds } = invasionReady(seed);
      state.playerFaction = 'russia';
      performOperation(state, 'usa', { operation: 'invasion', unitIds, zoneId: 'laptev' });
      const repelled = state.zones.laptev.controller === 'russia';
      expect(state.unlockedAchievements.includes('first_blood')).toBe(repelled);
    }
  });
});

describe('once per turn (ISS-037)', () => {
  it('rests units that did not act and readies those that did', () => {
    const state = emptyGame();
    const rested = addUnit(state, 'usa', 'aircraft', 'alaska', { strength: 70 });
    const busy = addUnit(state, 'usa', 'surface_fleet', 'alaska', { strength: 70 });
    performMove(state, 'usa', [busy.id], 'bering_us');
    expect(busy.status).toBe('deployed');
    tickMilitary(state);
    expect(rested.strength).toBe(80);
    expect(busy).toMatchObject({ strength: 70, status: 'ready', acted: false });
  });

  it('repairs damaged units above the threshold', () => {
    const state = emptyGame();
    const unit = addUnit(state, 'usa', 'aircraft', 'alaska', { strength: 45, status: 'damaged' });
    expect(checkOperation(state, 'usa', { operation: 'strike', unitIds: [unit.id], zoneId: 'chukchi_ru' }).reason).toContain('too damaged');
    tickMilitary(state);
    expect(unit.status).toBe('damaged');
    tickMilitary(state);
    expect(unit).toMatchObject({ strength: 65, status: 'ready' });
  });
});

describe('blockades (ISS-039)', () => {
  const blockaded = (): { state: GameState; fleet: string } => {
    const state = emptyGame();
    const fleet = addUnit(state, 'usa', 'surface_fleet', 'alaska').id;
    performOperation(state, 'usa', { operation: 'blockade', unitIds: [fleet], zoneId: 'nsr_east' });
    return { state, fleet };
  };

  it('costs the target income for two turns, then ends', () => {
    const { state } = blockaded();
    const res = state.factions.russia.resources;
    const drain = blockadeDrain(state.zones.nsr_east);
    expect(blockadeAt(state, 'nsr_east')).toMatchObject({ by: 'usa', target: 'russia', turnsLeft: 2 });
    const start = res.economicOutput;
    tickMilitary(state);
    expect(res.economicOutput).toBe(start - drain);
    tickMilitary(state);
    expect(res.economicOutput).toBe(start - 2 * drain);
    expect(blockadeAt(state, 'nsr_east')).toBeUndefined();
    tickMilitary(state);
    expect(res.economicOutput).toBe(start - 2 * drain);
    expect(eventsOf(state, 'income')).toHaveLength(2);
  });

  it('never drains below zero', () => {
    const { state } = blockaded();
    state.factions.russia.resources.economicOutput = 3;
    tickMilitary(state);
    expect(state.factions.russia.resources.economicOutput).toBe(0);
  });

  it('is broken by defeating the blockaders', () => {
    const { state, fleet } = blockaded();
    const blockader = state.militaryUnits.find(u => u.id === fleet)!;
    blockader.strength = 20;
    const hunters = [addUnit(state, 'russia', 'submarine', 'laptev').id, addUnit(state, 'russia', 'aircraft', 'laptev').id];
    performOperation(state, 'russia', { operation: 'intercept', unitIds: hunters, zoneId: 'nsr_east' });
    expect(eventsOf(state, 'battle')[0].data.success).toBe(true);
    expect(blockadeAt(state, 'nsr_east')).toBeUndefined();
  });

  it('ends when the ships leave', () => {
    const { state, fleet } = blockaded();
    tickMilitary(state);
    nextTurn(state);
    performMove(state, 'usa', [fleet], 'alaska');
    expect(blockadeAt(state, 'nsr_east')).toBeUndefined();
  });
});

describe('the other operations have a real effect', () => {
  it('patrol trains crews and exposes submarines', () => {
    const state = emptyGame();
    const wing = addUnit(state, 'usa', 'aircraft', 'alaska');
    const sub = addUnit(state, 'russia', 'submarine', 'high_arctic_west', { stealthed: true });
    performOperation(state, 'usa', { operation: 'patrol', unitIds: [wing.id], zoneId: 'high_arctic_west' });
    expect(wing).toMatchObject({ location: 'high_arctic_west', experience: 28 });
    expect(sub.stealthed).toBe(false);
  });

  it('digging in makes defenders harder to beat until they act', () => {
    const { state, unitIds } = invasionReady();
    const guard = addUnit(state, 'russia', 'ground_forces', 'laptev');
    const order = { operation: 'invasion' as const, unitIds, zoneId: 'laptev' };
    const before = checkOperation(state, 'usa', order).odds;
    performOperation(state, 'russia', { operation: 'defense', unitIds: [guard.id], zoneId: 'laptev' });
    expect(checkOperation(state, 'usa', order).odds).toBeLessThan(before);
    tickMilitary(state);
    expect(guard.entrenched).toBe(true);
    nextTurn(state);
    performMove(state, 'russia', [guard.id], 'kara');
    expect(guard.entrenched).toBe(false);
  });

  it('withdrawal brings damaged units home and repairs them', () => {
    const state = emptyGame();
    const unit = addUnit(state, 'usa', 'surface_fleet', 'giuk_gap', { strength: 30, status: 'damaged' });
    performOperation(state, 'usa', { operation: 'evacuation', unitIds: [unit.id], zoneId: 'alaska' });
    expect(unit).toMatchObject({ location: 'alaska', strength: 45 });
  });

  it('nuclear alert needs open conflict', () => {
    const state = emptyGame();
    const sub = addUnit(state, 'usa', 'submarine', 'alaska');
    const order = { operation: 'nuclear_alert' as const, unitIds: [sub.id], zoneId: 'kara' };
    expect(checkOperation(state, 'usa', order).reason).toContain('open conflict');
    getTensionBetween(state, 'usa', 'russia')!.tensionLevel = 'conflict';
    expect(checkOperation(state, 'usa', order).ok).toBe(true);
    const from = state.nuclearReadiness;
    performOperation(state, 'usa', order);
    expect(eventsOf(state, 'nuclear')[0].data.from).toBe(from);
    expect(state.nuclearReadiness).not.toBe(from);
  });
});

describe('starting units', () => {
  it('never share an id with units built later', () => {
    const state = newGame();
    state.factions.usa.resources.economicOutput = 9999;
    for (let i = 0; i < 12; i++) performBuild(state, 'usa', 'ground_forces', 'alaska');
    const ids = state.militaryUnits.map(u => u.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('are the same for the same seed', () => {
    const units = (seed: number): string => {
      const state = emptyGame('usa', seed);
      seedRng(state, seed);
      return JSON.stringify(generateStartingUnits(state, 'russia'));
    };
    expect(units(3)).toBe(units(3));
    expect(units(3)).not.toBe(units(4));
  });
});
