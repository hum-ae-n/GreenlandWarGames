// No crisis comes twice in a match, the same seed always brings the same ones, and the next match brings others (ISS-389, ISS-398).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import { CRISES, crisesAhead, crisesHad, generateCrisis } from '../../src/game/drama';
import { FOLLOW_UPS, MORE_CRISES } from '../../src/game/moreCrises';
import { applyCrisisChoice, rollCrisis } from '../../src/game/commands/crisis';
import { freshSeed, noteCrises } from '../../src/app/freshSeed';
import { createSession } from '../../src/game/session';
import type { FactionId, GameState } from '../../src/types/game';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 600_000 });

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const titlesOf = (events: readonly { kind: string; actor: string; title: string }[]): string[] =>
  events.filter(e => e.kind === 'crisis' && e.actor === 'world').map(e => e.title);

/** Turns with nothing but crises in them, answered by the same rule each time. */
const crisesOf = (faction: FactionId, seed: number, answer: (n: number) => number, relations: (game: GameState) => void = () => undefined): string[] => {
  const { game } = createSession(faction, seed);
  relations(game);
  const titles: string[] = [];
  for (game.turn = 1; game.turn <= 20; game.turn++) {
    rollCrisis(game);
    const crisis = game.activeCrisis;
    if (!crisis) continue;
    titles.push(crisis.title);
    applyCrisisChoice(game, crisis.choices[answer(titles.length) % crisis.choices.length].id);
    if (game.outcome) break;
  }
  return titles;
};

describe('no crisis twice in a match', () => {
  it('in whole matches of every power and player', () => {
    let crises = 0;
    for (const faction of POWERS) for (const bot of ['passive', 'claimer', 'competent'] as const) for (let seed = 1; seed <= 6; seed++) {
      const titles = titlesOf(playMatch(faction, seed, bot).events);
      expect(new Set(titles).size, `${faction} ${bot} ${seed}: ${titles.join(' / ')}`).toBe(titles.length);
      crises += titles.length;
    }
    expect(crises / 72).toBeGreaterThan(3.5);
  });

  it('in 2,000 matches of nothing but crises, friends on the phone included', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 2000; seed++) {
      const titles = crisesOf(POWERS[seed % 4], seed * 7919, n => n * seed);
      expect(new Set(titles).size, titles.join(' / ')).toBe(titles.length);
      titles.forEach(title => seen.add(title));
    }
    expect(seen.size).toBeGreaterThan(40);
  });

  it('in a save from before there was a pile: what it has had stays away', () => {
    const { game } = createSession('usa', 11);
    game.turn = 9;
    delete game.crisisMarks;
    game.track!.lastSeen = { 'crisis:spy': 3, 'crisis:ally': 4 };
    for (let i = 0; i < 200; i++) expect(generateCrisis(game)?.type ?? '').not.toMatch(/diplomatic_incident|allied_request/);
    expect(new Set(crisesHad(game)).size).toBe(crisesHad(game).length);
  });
});

describe('the pile', () => {
  it('has one title for each crisis, and no id twice', () => {
    expect(new Set(CRISES.map(c => c.id)).size).toBe(CRISES.length);
    expect(MORE_CRISES.length + FOLLOW_UPS.length).toBeGreaterThanOrEqual(35);
  });

  it('follows from the seed', () => {
    for (let seed = 1; seed <= 40; seed++) {
      expect(crisesOf('eu', seed, n => n)).toEqual(crisesOf('eu', seed, n => n));
      expect(crisesAhead(seed)).toEqual(crisesAhead(seed));
    }
    expect(crisesAhead(1)).not.toEqual(crisesAhead(2));
  });

  it('of new crises has gambles in it: at least four in ten answers can fail', () => {
    const { game } = createSession('usa', 3);
    game.turn = 9;
    game.zones.greenland_south.controller = 'usa';
    game.crisisMarks = { answers: Object.fromEntries(['spy', 'defector', 'blockade', 'ship', 'ally'].map(id => [id, { turn: 3, choice: 'x', worked: true, who: 'canada' as const }])) };
    const choices = [...MORE_CRISES.filter(c => !c.when || c.when(game)), ...FOLLOW_UPS].flatMap(c => c.make(game).choices);
    const gambles = choices.filter(c => c.successChance !== undefined);
    expect(gambles.length / choices.length).toBeGreaterThan(0.4);
    gambles.forEach(c => {
      expect(c.successChance).toBeGreaterThanOrEqual(30);
      expect(c.successChance).toBeLessThanOrEqual(80);
    });
  });
});

describe('an earlier answer comes back', () => {
  const after = (id: string, choice: string): GameState => {
    const { game } = createSession('usa', 5);
    game.zones.greenland_south.controller = 'usa';
    game.relations.filter(r => r.factions.includes('usa') && r.factions.includes('russia')).forEach(r => { r.tensionLevel = 'crisis'; });
    game.turn = 5;
    game.activeCrisis = CRISES.find(c => c.id === id)!.make(game) as unknown as NonNullable<GameState['activeCrisis']>;
    // The dice are not the subject here.
    game.activeCrisis.choices.forEach(c => { delete c.successChance; });
    applyCrisisChoice(game, choice);
    return game;
  };
  const kind = (id: string) => FOLLOW_UPS.find(c => c.id === id)!;

  it.each([
    ['spy_book', 'spy', 'deny_everything', /never heard of me/],
    ['general_raise', 'defector', 'accept_defector', /brought over on turn 5/],
    ['mural', 'blockade', 'token_concessions', /On turn 5/],
    ['cafe_full', 'arrest', 'open_cafe', /on turn 5.*Russian owner/],
    ['ally_again', 'ally', 'full_support', /sent the fleet on turn 5/],
    ['ally_again', 'ally', 'refuse', /left it alone on turn 5/],
  ])('%s remembers %s: %s', (id, first, choice, words) => {
    const game = after(first, choice);
    expect(kind(id).when!(game), 'too soon').toBe(false);
    game.turn = 8;
    expect(kind(id).when!(game)).toBe(true);
    const crisis = kind(id).make(game);
    expect(crisis.description).toMatch(words);
    [crisis.title, crisis.description, crisis.timeout!.text, ...crisis.choices.flatMap(c => [c.label, c.description])]
      .forEach(text => expect(text).not.toMatch(/undefined|null|\{|\}/));
    expect(crisis.description.split(/\s+/).length).toBeLessThanOrEqual(60);
  });

  it.each([['general_raise', 'defector', 'reject_trap'], ['mural', 'blockade', 'negotiate_rights'], ['cafe_full', 'arrest', 'respect_court']])(
    '%s does not follow every answer to %s', (id, first, choice) => {
      const game = after(first, choice);
      game.turn = 12;
      expect(kind(id).when!(game)).toBe(false);
    });
});

describe('the next match', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts on a seed whose first crises were not in the last ones', () => {
    vi.stubGlobal('localStorage', new FakeStorage());
    let state = 1;
    const draw = (): number => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0);
    let shared = 0;
    let all = 0;
    let last: string[] = [];
    for (let match = 0; match < 60; match++) {
      const seed = freshSeed(undefined, draw);
      const { game } = createSession('usa', seed);
      const titles: string[] = [];
      for (game.turn = 1; game.turn <= 20; game.turn++) {
        rollCrisis(game);
        if (!game.activeCrisis) continue;
        titles.push(game.activeCrisis.title);
        applyCrisisChoice(game, game.activeCrisis.choices[0].id);
        noteCrises(game);
      }
      shared += titles.filter(t => last.includes(t)).length;
      all += titles.length;
      last = titles;
    }
    expect(shared / all).toBeLessThan(0.05);
  });

  it('takes any seed when nothing is remembered or the browser keeps nothing', () => {
    expect(freshSeed([], () => 77)).toBe(77);
    vi.stubGlobal('localStorage', undefined);
    expect(() => noteCrises(createSession('eu', 3).game)).not.toThrow();
    expect(typeof freshSeed()).toBe('number');
  });
});
