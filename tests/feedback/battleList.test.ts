import { describe, expect, it } from 'vitest';
import { shortenLosses } from '../../src/features/zone/battlePlan';
import type { Fighter } from '../../src/features/zone/battlePlan';

const units: Fighter[] = [
  { key: 'a', side: 'attacker', type: 'surface_fleet' },
  { key: 'b', side: 'attacker', type: 'aircraft', loss: { owner: 'usa', unitId: '1', unitType: 'aircraft', damage: 9, destroyed: false } },
  { key: 'c', side: 'attacker', type: 'submarine', loss: { owner: 'usa', unitId: '2', unitType: 'submarine', damage: 100, destroyed: true } },
  { key: 'd', side: 'attacker', type: 'ground_forces' },
  { key: 'e', side: 'attacker', type: 'missile_battery' },
];

describe('the list of losses in a battle report', () => {
  it('shows every unit when there is room, the worst first', () => {
    const { shown, more } = shortenLosses(units, false, 5);
    expect(shown.map(u => u.key)).toEqual(['c', 'b', 'a', 'd', 'e']);
    expect(more).toBe(0);
  });

  it('keeps a row for the count, and one for the garrison, when there is not', () => {
    for (const garrison of [false, true])
      for (let rows = 1; rows <= 7; rows++) {
        const { shown, more } = shortenLosses(units, garrison, rows);
        const used = shown.length + (more ? 1 : 0) + (garrison ? 1 : 0);
        expect(shown.length + more).toBe(units.length);
        if (rows >= (garrison ? 2 : 1)) expect(used).toBeLessThanOrEqual(rows);
      }
    expect(shortenLosses(units, false, 3)).toMatchObject({ more: 3 });
    expect(shortenLosses(units, true, 3).shown.map(u => u.key)).toEqual(['c']);
  });
});
