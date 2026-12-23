import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHALLENGE, DIFFICULTIES, applyDifficulty, difficultyOf, eventSeverity, planningOf } from '../../src/game/difficulty';
import type { DifficultyId } from '../../src/game/difficulty';
import { MAJOR_POWERS } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { newGame } from '../military/helpers';

const at = (id: DifficultyId, faction: FactionId = 'usa') => {
  const state = newGame(faction);
  const before = structuredClone(state.factions);
  applyDifficulty(state, id);
  const gained = (f: FactionId) => ({
    economy: state.factions[f].resources.economicOutput - before[f].resources.economicOutput,
    influence: state.factions[f].resources.influencePoints - before[f].resources.influencePoints,
  });
  return { state, gained };
};
const summary = (id: DifficultyId): string => DIFFICULTIES.find(d => d.id === id)!.summary;

describe('difficulty (ISS-106)', () => {
  it('is Diplomat when a saved match says nothing', () => {
    expect(difficultyOf(newGame())).toBe('diplomat');
    expect(eventSeverity(newGame())).toBe(1);
  });

  it.each(MAJOR_POWERS)('gives %s and its rivals exactly what the sentence says', me => {
    const rivals = MAJOR_POWERS.filter(f => f !== me);
    const nothing = { economy: 0, influence: 0 };

    const easy = at('observer', me);
    const own = summary('observer').match(/^You start with (\d+) extra economy and (\d+) extra influence/)!;
    expect(easy.gained(me)).toEqual({ economy: Number(own[1]), influence: Number(own[2]) });
    rivals.forEach(f => expect(easy.gained(f)).toEqual(nothing));

    const even = at('diplomat', me);
    expect(summary('diplomat')).toContain('Nobody gets a bonus');
    MAJOR_POWERS.forEach(f => expect(even.gained(f)).toEqual(nothing));

    const hard = at('commander', me);
    const theirs = summary('commander').match(/^Each rival great power starts with (\d+) extra economy and (\d+) extra influence/)!;
    rivals.forEach(f => expect(hard.gained(f)).toEqual({ economy: Number(theirs[1]), influence: Number(theirs[2]) }));
    [me, 'canada' as const, 'norway' as const, 'denmark' as const].forEach(f => expect(hard.gained(f)).toEqual(nothing));
  });

  it('states the size of crises, and plans better the harder it gets', () => {
    const size = (id: DifficultyId): number => {
      const [, percent, direction] = summary(id).match(/(\d+)% (less|more)/) ?? ['', '0', 'more'];
      return 1 + (direction === 'less' ? -1 : 1) * Number(percent) / 100;
    };
    DIFFICULTIES.forEach(({ id }) => expect(eventSeverity(at(id).state)).toBe(size(id)));
    const [easy, even, hard] = DIFFICULTIES.map(({ id }) => planningOf(at(id).state));
    expect(easy.slip).toBeGreaterThan(even.slip);
    expect(easy.noise).toBeGreaterThan(even.noise);
    expect(even.noise).toBeGreaterThan(hard.noise);
    expect(hard.looksAhead).toBe(true);
  });

  it('rates every great power in at most 12 words', () => {
    MAJOR_POWERS.forEach(f => {
      expect(CHALLENGE[f]!.stars).toBeGreaterThanOrEqual(1);
      expect(CHALLENGE[f]!.why.split(' ').length).toBeLessThanOrEqual(12);
    });
  });

  it('imports nothing but types, because the title screen loads it', () => {
    const source = readFileSync(new URL('../../src/game/difficulty.ts', import.meta.url), 'utf8');
    const imports = source.split('\n').filter(line => line.startsWith('import'));
    imports.forEach(line => expect(line).toMatch(/^import type /));
  });
});
