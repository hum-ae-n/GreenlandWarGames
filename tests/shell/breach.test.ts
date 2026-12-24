import { describe, expect, it } from 'vitest';
import { breachOf } from '../../src/components/MilitaryPanelParts';
import { tensionStep } from '../../src/game/drama';
import { getTensionBetween } from '../../src/game/state';
import type { OperationType } from '../../src/game/military';
import { createSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';

const { game } = createSession('usa', 7);
const powers = (Object.keys(game.factions) as FactionId[]).filter(id => id !== 'usa');
const treatiesWith = (id: FactionId): readonly string[] => getTensionBetween(game, 'usa', id)?.treaties ?? [];
const partner = powers.find(id => treatiesWith(id).length > 0)!;
const stranger = powers.find(id => treatiesWith(id).length === 0)!;
const order = (target: FactionId) => ({ target, tension: [{ faction: target, amount: 30 }], cost: { ap: 1, legitimacy: 9 } });
const ask = (operation: OperationType, target: FactionId) => breachOf(game, 'usa', operation, order(target) as unknown as Parameters<typeof breachOf>[3]);

describe('an attack on a treaty partner', () => {
  it('is asked about once more, and names the treaty and what is lost', () => {
    (['invasion', 'strike', 'blockade', 'intercept', 'nuclear_alert'] as const).forEach(operation => {
      const breach = ask(operation, partner)!;
      expect(breach.partner).toBe(game.factions[partner].shortName);
      expect(breach.treaties).toEqual(treatiesWith(partner));
      const losses = breach.losses.join(' ');
      treatiesWith(partner).forEach(name => expect(losses).toContain(name));
      expect(losses).toContain('9 legitimacy');
      expect(losses).toContain(`tension rises by ${tensionStep(30)}`);
    });
  });

  it('is not asked about when there is no treaty, or no attack', () => {
    expect(ask('invasion', stranger)).toBeNull();
    expect(ask('patrol' as OperationType, partner)).toBeNull();
  });
});
