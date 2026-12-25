import { describe, expect, it } from 'vitest';
import { PLAYABLE_FACTIONS } from '../../src/data/factions';
import { neighborsOf } from '../../src/game/adjacency';
import { runCommand } from '../../src/game/commands';
import { garrisonOf } from '../../src/game/military';
import { checkOperation, legalTargetZones, optionsFor, performOperation, previewOperation, unitsAt } from '../../src/game/operations';
import type { OperationOrder } from '../../src/game/operations';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { setZoneController } from '../../src/game/state';
import { canSee, knownForces } from '../../src/game/visibility';
import type { FactionId, GameState } from '../../src/types/game';
import { addUnit, emptyGame, eventsOf } from './helpers';

/** A match a passive player sits through. */
const watch = (faction: FactionId, seed: number, look: (state: GameState) => void): void => {
  let session: GameSession = createSession(faction, seed);
  for (let guard = 0; guard < 80 && !session.game.outcome; guard++) {
    look(session.game);
    const crisis = session.game.activeCrisis;
    session = runCommand(session, session.game.nuclearPrompt ? { type: 'resolve_nuclear', choice: 'deescalate' }
      : crisis ? { type: 'resolve_crisis', choiceId: crisis.choices[crisis.choices.length - 1].id }
        : { type: 'end_turn' }).session;
  }
};

const inside = (value: number, [low, high]: [number, number]): boolean => value >= low && value <= high;

/** The US can reach Murmansk from the North Pole's side but has no zone next to it. */
const hiddenTarget = (seed = 1): { state: GameState; order: OperationOrder } => {
  const state = emptyGame('usa', seed);
  const zoneId = 'kara';
  const base = neighborsOf(zoneId).flatMap(neighborsOf).find(id =>
    id !== zoneId && !neighborsOf(zoneId).includes(id) && !state.zones[id].controller)!;
  const unitIds = (['ground_forces', 'aircraft', 'surface_fleet'] as const).map(t => addUnit(state, 'usa', t, base).id);
  return { state, order: { operation: 'invasion', zoneId, unitIds } };
};

describe('what a power can see (ISS-147)', () => {
  it('its own zones, their neighbours, zones with one of its units, and nothing else', () => {
    const state = emptyGame('usa');
    expect(canSee(state, 'usa', 'alaska')).toBe(true);
    neighborsOf('alaska').forEach(id => expect(canSee(state, 'usa', id), id).toBe(true));
    expect(canSee(state, 'usa', 'murmansk')).toBe(false);
    addUnit(state, 'usa', 'submarine', 'murmansk');
    expect(canSee(state, 'usa', 'murmansk')).toBe(true);
    expect(canSee(state, 'china', 'murmansk')).toBe(false);
  });

  it('a zone it has a report on, for that turn and the next', () => {
    let session = createSession('usa', 4);
    const zoneId = 'murmansk';
    expect(canSee(session.game, 'usa', zoneId)).toBe(false);
    const result = runCommand(session, { type: 'zone_action', actionId: 'intel', zoneId });
    expect(result.ok).toBe(true);
    session = result.session;
    expect(knownForces(session.game, 'usa', zoneId).exact).toBe(true);
    expect(canSee(session.game, 'china', zoneId)).toBe(false);
    session.game.turn++;
    expect(canSee(session.game, 'usa', zoneId)).toBe(true);
    session.game.turn++;
    expect(canSee(session.game, 'usa', zoneId)).toBe(false);
  });

  it('gives ranges that hold the truth through a whole match, for all four powers', () => {
    let hidden = 0;
    const places = new Set<number>();
    PLAYABLE_FACTIONS.forEach((faction, i) => watch(faction, 20 + i, state => {
      Object.values(state.zones).forEach(zone => {
        const forces = knownForces(state, faction, zone.id);
        const garrison = garrisonOf(zone);
        const units = unitsAt(state, zone.id).filter(u => u.owner !== faction);
        expect(inside(garrison, forces.garrison), `${zone.id}: ${garrison} in ${forces.garrison}`).toBe(true);
        expect(inside(units.length, forces.units), `${zone.id}: ${units.length} in ${forces.units}`).toBe(true);
        expect(knownForces(state, faction, zone.id)).toEqual(forces);
        expect(forces.exact).toBe(canSee(state, faction, zone.id));
        if (forces.exact) {
          expect(forces.seen).toHaveLength(units.length);
          return;
        }
        hidden++;
        expect(forces.seen).toEqual([]);
        expect(forces.units[0]).toBeLessThan(forces.units[1]);
        if (zone.controller) {
          expect(forces.garrison[1] - forces.garrison[0]).toBeGreaterThanOrEqual(3);
          places.add(garrison - forces.garrison[0]);
        }
      });
    }));
    expect(hidden).toBeGreaterThan(300);
    // The truth is not always at the same place in the range.
    expect(places.size).toBeGreaterThanOrEqual(5);
  }, 60000);
});

describe('orders against hidden forces', () => {
  it('show a range of odds that holds the true chance, all match long', () => {
    let checked = 0;
    PLAYABLE_FACTIONS.forEach((faction, i) => watch(faction, 40 + i, state => {
      Object.keys(state.zones).forEach(zoneId => optionsFor(state, faction, zoneId).forEach(({ order, preview }) => {
        if (preview.known) {
          expect(preview.oddsRange).toBeUndefined();
          return;
        }
        if (!preview.oddsRange) return;
        const truth = checkOperation(state, faction, order);
        checked++;
        expect(inside(truth.odds, preview.oddsRange), `${order.operation} ${zoneId}: ${truth.odds} in ${preview.oddsRange}`).toBe(true);
        expect(preview.odds).not.toBeNaN();
      }));
    }));
    expect(checked).toBeGreaterThan(100);
  }, 120000);

  it('look the same whatever is there, as long as the estimate is the same', () => {
    const { state, order } = hiddenTarget();
    const shown = JSON.stringify(previewOperation(state, 'usa', order));
    const own = knownForces(state, 'usa', 'kara').garrison;
    let same = 0;
    for (let garrison = own[0]; garrison <= own[1]; garrison++) {
      state.zones.kara.militaryPresence.russia = garrison;
      expect(knownForces(state, 'usa', 'kara').garrison).toEqual(own);
      const text = JSON.stringify(previewOperation(state, 'usa', order));
      if (text === shown) same++;
    }
    expect(same).toBeGreaterThan(1);
  });

  it('name no unit, exact garrison or power', () => {
    const { state, order } = hiddenTarget();
    addUnit(state, 'russia', 'missile_battery', 'kara');
    state.zones.kara.militaryPresence.russia = 23;
    const preview = previewOperation(state, 'usa', order);
    expect(preview.known).toBe(false);
    expect(preview.oddsRange![0]).toBeLessThan(preview.oddsRange![1]);
    const text = JSON.stringify([preview.factors, preview.reasons, preview.reason, preview.warnings, preview.gain, preview.setback]);
    expect(text).not.toContain('Missile');
    expect(text).not.toContain('Garrison of');
    expect(text).not.toContain('against');
  });

  it('do not say for free that a hidden zone is empty or who is in it', () => {
    const { state, order } = hiddenTarget();
    const wing = order.unitIds[1];
    const ask = (operation: OperationOrder['operation'], zoneId = 'kara') =>
      JSON.stringify(previewOperation(state, 'usa', { operation, zoneId, unitIds: [wing] }));
    const before = ask('intercept');
    addUnit(state, 'russia', 'aircraft', 'kara');
    expect(ask('intercept')).toBe(before);

    const empty = Object.keys(state.zones).find(id => !state.zones[id].controller && !canSee(state, 'usa', id))!;
    const calm = ask('strike', empty);
    const marked = legalTargetZones(state, 'usa');
    addUnit(state, 'china', 'submarine', empty);
    expect(ask('strike', empty)).toBe(calm);
    expect(legalTargetZones(state, 'usa')).toEqual(marked);

    // A blind strike on nothing is allowed, and wasted.
    state.militaryUnits = state.militaryUnits.filter(u => u.location !== 'kara');
    state.zones.kara.militaryPresence.russia = 0;
    expect(checkOperation(state, 'usa', { operation: 'strike', zoneId: 'kara', unitIds: [wing] }).ok).toBe(true);
    performOperation(state, 'usa', { operation: 'strike', zoneId: 'kara', unitIds: [wing] });
    expect(eventsOf(state, 'battle')[0].text).toContain('Nobody was there');
  });

  it('become exact once a report is in', () => {
    const session = createSession('usa', 4);
    const { game } = session;
    const zoneId = 'murmansk';
    const order: OperationOrder = {
      operation: 'strike', zoneId, unitIds: [addUnit(game, 'usa', 'aircraft', 'giuk_gap').id],
    };
    expect(previewOperation(game, 'usa', order).oddsRange).toBeDefined();
    const after = runCommand(session, { type: 'zone_action', actionId: 'intel', zoneId }).session.game;
    const preview = previewOperation(after, 'usa', order);
    expect(preview.oddsRange).toBeUndefined();
    expect(preview.odds).toBe(checkOperation(after, 'usa', order).odds);
  });

  it('leave the match untouched and give the same answer twice', () => {
    const { state, order } = hiddenTarget();
    const before = structuredClone(state);
    const first = previewOperation(state, 'usa', { ...order, stance: 'all_out' });
    const options = optionsFor(state, 'usa', 'kara');
    expect(previewOperation(state, 'usa', { ...order, stance: 'all_out' })).toEqual(first);
    expect(optionsFor(state, 'usa', 'kara')).toEqual(options);
    legalTargetZones(state, 'usa');
    expect(state).toEqual(before);
  });

  it('report both the range that was shown and the true chance', () => {
    const { state, order } = hiddenTarget();
    setZoneController(state, 'north_pole', 'usa');
    const { oddsRange } = previewOperation(state, 'usa', order);
    const { odds } = checkOperation(state, 'usa', order);
    performOperation(state, 'usa', order);
    const [battle] = eventsOf(state, 'battle');
    expect(battle.data.oddsRange).toEqual(oddsRange);
    expect(battle.data.odds).toBe(odds);
  });
});
