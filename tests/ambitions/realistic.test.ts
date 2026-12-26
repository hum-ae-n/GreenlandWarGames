import { describe, expect, it, vi } from 'vitest';
import { wordsIn } from '../../src/features/feedback/punch';
import { ambitionChoices } from '../../src/game/ambitions';
import { RULES, needOf } from '../../src/game/rules';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';
import { settle } from '../spine/followers';

vi.setConfig({ testTimeout: 600_000 });

describe('the list of goals starts on one that can be won (ISS-369)', () => {
  it.each(MAJOR_POWERS)('for %s the first card has turns to spare, and those without any say so', faction => {
    let tight = 0;
    for (let seed = 1; seed <= 8; seed++) for (const untilTurn of [7, 10, 13]) {
      const session = settle(playMatch(faction, seed, 'claimer', { untilTurn }).session);
      if (session.game.outcome) continue;
      const choices = ambitionChoices(session);
      const spare = choices.map(c => RULES.maxTurns - c.bestTurn!);
      const where = `${faction} ${seed}, turn ${untilTurn}: ${choices.map(c => `${c.id} ${c.bestTurn}`).join(', ')}`;
      choices.forEach((c, i) => {
        expect(!!c.tight, where).toBe(spare[i] < 2);
        if (!c.tight) return;
        tight++;
        expect(wordsIn(c.tight)).toBeLessThanOrEqual(5);
        // Whatever has room comes before whatever has none.
        choices.slice(i).forEach(later => expect(later.tight, where).toBeTruthy());
      });
      // Whatever is further along or one's own may go first, but only with three evenings to spare, or within one of the best.
      expect(spare[0], where).toBeGreaterThanOrEqual(Math.min(3, Math.max(...spare) - 1));
    }
    expect(tight).toBeGreaterThan(0);
  });

  it('never tells the USA to begin with science that is ready on turn 18 or 19', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const session = settle(playMatch('usa', seed, 'claimer', { untilTurn: 7 }).session);
      const choices = ambitionChoices(session);
      const science = choices.find(c => c.id === 'scientific');
      if (science && science.bestTurn! >= 18 && choices.some(c => c.id !== 'scientific' && c.bestTurn! <= 14)) expect(choices[0].id).not.toBe('scientific');
    }
  });

  it('counts zones and treaties as fast as orders go, not as fast as armies and pens do', () => {
    const { session } = playMatch('china', 3, 'passive', { untilTurn: 7 });
    const hegemonic = ambitionChoices(session).find(c => c.id === 'hegemonic');
    const held = Object.values(session.game.zones).filter(z => z.controller === 'china').length;
    if (hegemonic) expect(hegemonic.bestTurn).toBeGreaterThanOrEqual(Math.min(RULES.maxTurns, 7 + (needOf(session.game, 'china').hegemonicZones - 1 - held) * 2));
  });
});
