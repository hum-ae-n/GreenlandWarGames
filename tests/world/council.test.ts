import { describe, expect, it } from 'vitest';
import { describeHold, standoffView, stepNuclear } from '../../src/game/commands/nuclear';
import { drainEvents } from '../../src/game/events';
import { trackOf } from '../../src/game/history';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import { getTensionBetween } from '../../src/game/state';

describe('the Arctic Council ends a standoff (ISS-259)', () => {
  it('by a video call, for the price that was shown', () => {
    const { settlement, maxTurns } = RULES.nuclear;
    for (let seed = 1; seed <= 60; seed++) {
      const { game } = createSession('usa', seed);
      Object.assign(getTensionBetween(game, 'usa', 'russia')!, { tensionLevel: 'conflict', tensionValue: 60 });
      Object.assign(game, { turn: 9, nuclearReadiness: 'defcon2', standoff: { rival: 'russia', startedTurn: 7, turns: maxTurns } });
      trackOf(game).lastReadiness = 'defcon2';
      expect(describeHold(standoffView(game)!)).toContain(
        `ends it by video call: you lose ${settlement.influence} influence and ${settlement.legitimacy} legitimacy.`);
      const before = { ...game.factions.usa.resources };
      stepNuclear(game);
      const end = drainEvents(game).find(e => e.kind === 'nuclear' && e.title.startsWith('The Arctic Council'));
      // Russia stepped back first.
      if (!end) continue;
      expect(end.text).toMatch(/video call in which nobody could find the button/);
      expect(end.text).toContain(`-${settlement.influence} influence, -${settlement.legitimacy} legitimacy`);
      expect(before.influencePoints - game.factions.usa.resources.influencePoints).toBe(settlement.influence);
      expect(before.legitimacy - game.factions.usa.resources.legitimacy).toBe(settlement.legitimacy);
      expect(game.nuclearReadiness).toBe('defcon3');
      return;
    }
    throw new Error('The Council was never needed.');
  });
});
