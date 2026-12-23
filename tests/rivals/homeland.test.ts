import { describe, expect, it } from 'vitest';
import { ZONES } from '../../src/data/zones';
import { STANCE_IDS } from '../../src/game/military';
import {
  checkOperation, eligibleUnits, fullReserves, homeDefence, performOperation, previewOperation, tickMilitary,
} from '../../src/game/operations';
import { setZoneController } from '../../src/game/state';
import type { FactionId } from '../../src/types/game';
import { addUnit, emptyGame, newGame, nextTurn } from '../military/helpers';

const GREAT: FactionId[] = ['usa', 'russia', 'china', 'eu'];

describe('homelands (ISS-191)', () => {
  it('cannot be overrun on turn 1 with any stance and every unit in reach', () => {
    let tried = 0;
    for (const attacker of [...GREAT, 'canada', 'norway', 'denmark'] as FactionId[]) {
      for (let seed = 1; seed <= 12; seed++) {
        const state = newGame(attacker, seed);
        for (const zone of Object.values(ZONES)) {
          if (!zone.controller || zone.controller === attacker) continue;
          const unitIds = eligibleUnits(state, attacker, 'invasion', zone.id).map(u => u.id);
          for (const stance of STANCE_IDS) {
            const check = checkOperation(state, attacker, { operation: 'invasion', unitIds, zoneId: zone.id, stance });
            if (!check.ok) continue;
            tried++;
            expect(check.odds, `${attacker} into ${zone.name}, ${stance}`).toBeLessThanOrEqual(GREAT.includes(zone.controller) ? 60 : 75);
          }
        }
      }
    }
    expect(tried).toBeGreaterThan(100);
  });

  it('says so in the preview, and shows odds that hold the truth', () => {
    const state = newGame('usa');
    const unitIds = eligibleUnits(state, 'usa', 'invasion', 'chukchi_ru').map(u => u.id);
    const order = { operation: 'invasion' as const, unitIds, zoneId: 'chukchi_ru' };
    expect(previewOperation(state, 'usa', order).factors.join('; ')).toMatch(/Reserves of \d+: -\d+/);
    expect(previewOperation(state, 'usa', order).factors.join('; ')).toMatch(/Fighting for its homeland: -\d+/);

    // Kara Sea is out of sight, so its garrison is a range. The reserves are public.
    const far = emptyGame('usa');
    ['ground_forces', 'surface_fleet', 'aircraft', 'submarine', 'aircraft', 'surface_fleet'].forEach(t =>
      addUnit(far, 'usa', t as 'aircraft', 'high_arctic_west'));
    far.militaryUnits.forEach(u => { u.location = 'north_pole'; });
    const hidden = { operation: 'invasion' as const, unitIds: far.militaryUnits.map(u => u.id), zoneId: 'kara' };
    const outlook = previewOperation(far, 'usa', hidden);
    expect(outlook.known).toBe(false);
    expect(outlook.factors.join('; ')).toContain(`Homeland, reserves of ${fullReserves(far, 'russia')}`);
    const [low, high] = outlook.oddsRange!;
    const truth = checkOperation(far, 'usa', hidden).odds;
    expect(truth).toBeGreaterThanOrEqual(low);
    expect(truth).toBeLessThanOrEqual(high);
  });

  it('falls to a prepared attack later on: more units, and strikes that wear the reserves down', () => {
    const state = newGame('usa', 3);
    for (let i = 1; i < 9; i++) nextTurn(state);
    (['ground_forces', 'ground_forces', 'aircraft', 'aircraft', 'surface_fleet'] as const).forEach(t => addUnit(state, 'usa', t, 'alaska'));
    state.factions.usa.resources.legitimacy = 90;
    const order = { operation: 'invasion' as const, zoneId: 'chukchi_ru' };
    const force = (): string[] => eligibleUnits(state, 'usa', 'invasion', 'chukchi_ru').map(u => u.id);
    const before = checkOperation(state, 'usa', { ...order, unitIds: force() });
    expect(before.odds).toBeGreaterThanOrEqual(75);

    const [wing] = state.militaryUnits.filter(u => u.owner === 'usa' && u.type === 'aircraft');
    const reserves = homeDefence(state, 'chukchi_ru')!.reserves;
    performOperation(state, 'usa', { operation: 'strike', unitIds: [wing.id], zoneId: 'chukchi_ru' });
    const worn = homeDefence(state, 'chukchi_ru')!.reserves;
    expect(worn).toBeLessThan(reserves);
    tickMilitary(state);
    expect(homeDefence(state, 'chukchi_ru')!.reserves).toBeGreaterThan(worn);
  });

  it('belongs only to the power that has held it from the start, and tires as the match goes on', () => {
    const state = newGame('usa');
    expect(homeDefence(state, 'laptev')!.reserves).toBe(fullReserves(state, 'russia'));
    expect(homeDefence(state, 'north_pole')).toBeNull();
    setZoneController(state, 'laptev', 'usa');
    expect(homeDefence(state, 'laptev')).toBeNull();
    const early = fullReserves(state, 'russia');
    state.turn = 15;
    expect(fullReserves(state, 'russia')).toBeLessThan(early);
    expect(fullReserves(state, 'russia')).toBeGreaterThan(0);
  });

  it('counts treaty partners, but not those who are friends with the attacker', () => {
    const state = newGame('usa');
    expect(homeDefence(state, 'chukchi_ru', 'usa')!.partners).toEqual(['China']);
    // The USA and the EU are Norway's partners, and both are the USA's own friends.
    expect(homeDefence(state, 'barents_no', 'usa')!.partners).toEqual([]);
    expect(homeDefence(state, 'barents_no', 'russia')!.partners.length).toBe(2);
  });
});
