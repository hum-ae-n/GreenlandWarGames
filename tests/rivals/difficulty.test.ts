import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stepAmbitions } from '../../src/game/ambitions';
import { CHALLENGE, DIFFICULTIES, applyDifficulty, difficultyOf, eventSeverity, planningOf } from '../../src/game/difficulty';
import type { DifficultyId } from '../../src/game/difficulty';
import { AMBITIONS, RULES, apAllowance, needOf, realmUpkeep } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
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
    // A fourth action now and then, on the turns that the sentence gives, for them and for nobody else.
    const every = Number(summary('commander').match(/a fourth action every (\d+) turns/)![1]);
    for (let turn = 1; turn <= 20; turn++) {
      hard.state.turn = turn;
      rivals.forEach(f => expect(apAllowance(hard.state, f)).toBe(RULES.actionPoints + (turn % every === 0 ? 1 : 0)));
      [easy, even].forEach(({ state }) => { state.turn = turn; });
      expect([apAllowance(hard.state, me), apAllowance(hard.state, 'canada')]).toEqual([RULES.actionPoints, RULES.actionPoints]);
      rivals.forEach(f => expect([apAllowance(easy.state, f), apAllowance(even.state, f)]).toEqual([RULES.actionPoints, RULES.actionPoints]));
    }
    [me, 'canada' as const, 'norway' as const, 'denmark' as const].forEach(f => expect(hard.gained(f)).toEqual(nothing));
  });

  it('makes a large realm dearer for the player on Commander, and says so', () => {
    const extra = 7 - RULES.realm.freeZones;
    DIFFICULTIES.forEach(({ id, summary: words }) => {
      const dearer = words.includes('each zone beyond your third costs you three times as much to run');
      expect(dearer, id).toBe(id === 'commander');
      expect(realmUpkeep(at(id, 'russia').state, 'russia')).toBe(extra * RULES.realm.upkeep * (dearer ? 3 : 1));
      expect(realmUpkeep(at(id, 'usa').state, 'russia')).toBe(extra * RULES.realm.upkeep);
    });
    expect(RULES.realm.freeZones).toBe(3);
  });

  it('gives rivals one more turn to stop the player on Commander, and says so', () => {
    DIFFICULTIES.forEach(({ id, summary: words }) => {
      const longer = words.includes('your countdown to an early win takes a turn longer') ? 1 : 0;
      expect(longer, id).toBe(id === 'commander' ? 1 : 0);
      MAJOR_POWERS.forEach(me => {
        const { state } = at(id, me);
        MAJOR_POWERS.forEach(f => {
          const usual = needOf({}, f);
          const need = needOf(state, f);
          for (const goal of ['hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace'] as const)
            expect(need.turns[goal]).toBe(usual.turns[goal] + (f === me ? longer : 0));
          expect(need.scientificTurns).toBe(need.turns.scientific);
        });
      });
    });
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
    expect(summary('commander')).toContain('attacks you more often');
    expect(hard.boldness).toBeGreaterThan(even.boldness);
    expect(easy.boldness).toBe(even.boldness);
    DIFFICULTIES.forEach(({ id, summary: words }) => {
      expect(planningOf(at(id).state).declares, id).toBe(!words.includes('never declare an ambition'));
      const { state } = at(id);
      state.turn = 9;
      stepAmbitions({ ...createSession('usa', 1), game: state });
      expect(Object.keys(state.ambitions ?? {})).toHaveLength(planningOf(state).declares ? 1 : 0);
    });
  });

  it('gives the same rules one by one, each a short sentence with the number that is played', () => {
    const points = (id: DifficultyId): string => DIFFICULTIES.find(d => d.id === id)!.points.join(' ');
    DIFFICULTIES.forEach(({ id, points: list }) => {
      expect(list.length, id).toBeGreaterThanOrEqual(3);
      expect(list.length, id).toBeLessThanOrEqual(9);
      expect(new Set(list).size).toBe(list.length);
      list.forEach(line => {
        expect(line.length, line).toBeLessThanOrEqual(95);
        expect(line, line).toMatch(/^[A-Z].*\.$/);
      });
      // Whatever number the long sentence gives, the list gives too.
      const plain = summary(id).replace('a turn longer', '1 turn longer');
      (plain.match(/\d+/g) ?? []).forEach(n => expect(points(id), `${id}: ${n}`).toContain(n));
      const slip = /about (\d+) orders in 100/.exec(points(id));
      expect(slip ? Number(slip[1]) : 0, id).toBe(planningOf(at(id).state).slip);
      expect(points(id).includes('never declare an ambition'), id).toBe(!planningOf(at(id).state).declares);
    });
    expect(points('commander')).toContain(`They attack you ${planningOf(at('commander').state).boldness} times as readily.`);
    expect(points('commander')).toContain('three times as much to run');
    expect(points('diplomat')).toContain(`From turn ${AMBITIONS.fromTurn}`);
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
