import { describe, expect, it, vi } from 'vitest';
import { getLeaderForFaction } from '../../src/game/leaders';
import { applyCrisisChoice, rollCrisis, stepCrisis } from '../../src/game/commands/crisis';
import { ACHIEVEMENTS, CRISES, baseWithoutDate, cafeOnBoard, callerOf, createBoatsInIceCrisis, generateCrisis, matchRival } from '../../src/game/drama';
import type { CrisisChoice, CrisisEvent } from '../../src/game/drama';
import { spokenCrisis } from '../../src/features/news/crisisNames';
import { wordsIn } from '../../src/features/feedback/punch';
import { emit } from '../../src/game/events';
import { rememberTurn } from '../../src/game/rivalMind';
import { seedRng } from '../../src/game/rng';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { FactionId, GameState, TensionLevel } from '../../src/types/game';

// Hundreds of matches are set up here, and the machine may be busy.
vi.setConfig({ testTimeout: 60_000 });

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];

const relate = (game: GameState, other: FactionId, tensionLevel: TensionLevel, tensionValue = 50): void => {
  const rel = game.relations.find(r => r.factions.includes(game.playerFaction) && r.factions.includes(other))!;
  Object.assign(rel, { tensionLevel, tensionValue });
};

/** A match in which this power holds a piece of land and gets on worst with `rival`. */
const match = (me: FactionId, rival?: FactionId, seed = 3): GameState => {
  const { game } = createSession(me, seed);
  game.turn = 6;
  game.zones.greenland_south.controller = me;
  if (rival) POWERS.filter(f => f !== me).forEach(f => relate(game, f, f === rival ? 'crisis' : 'competition'));
  return game;
};

const make = (game: GameState, id: string): CrisisEvent => CRISES.find(c => c.id === id)!.make(game);

const everyCrisis = (): CrisisEvent[] => POWERS.flatMap(me => POWERS.filter(f => f !== me).flatMap(rival => {
  const all = CRISES.filter(c => !c.when || c.when(match(me, rival))).map(({ id }) => make(match(me, rival), id));
  const cable = match(me, rival);
  Object.values(cable.zones).forEach(z => { if (z.controller === me) z.controller = null; });
  cable.zones.norwegian_sea.controller = me;
  return [...all, make(cable, 'submarine')];
}));

const changes = (c: CrisisChoice['consequences'] | undefined): boolean =>
  !!c && Object.entries(c).some(([key, value]) => key !== 'leaderReaction' && (Array.isArray(value) ? value.length > 0 : !!value));

describe('every crisis', () => {
  it('has choices that change something, and a timeout or no time at all', () => {
    for (const crisis of [...everyCrisis(), createBoatsInIceCrisis(match('usa'))]) {
      expect(crisis.choices.length, crisis.title).toBeGreaterThanOrEqual(3);
      expect(new Set(crisis.choices.map(c => c.id)).size).toBe(crisis.choices.length);
      if (crisis.urgency === 'immediate') expect(crisis.timeout).toBeUndefined();
      else {
        expect(changes(crisis.timeout?.consequences), crisis.title).toBe(true);
        expect(crisis.turnsToRespond).toBeGreaterThan(1);
      }
      for (const c of crisis.choices) {
        expect(changes(c.consequences), `${crisis.title}: ${c.label}`).toBe(true);
        if (c.successChance !== undefined) expect(changes(c.failureConsequences), `${crisis.title}: ${c.label}`).toBe(true);
      }
    }
  });

  it('is written out in full, briefly, and has a name to be spoken of', () => {
    for (const crisis of everyCrisis()) {
      const text = [crisis.title, crisis.description, crisis.timeout?.text ?? '', ...crisis.choices.flatMap(c => [c.label, c.description])];
      text.forEach(t => expect(t).not.toMatch(/undefined|\{|\}|\bin the \w+ Coast|the the|\binto in\b/));
      // The log splits "title: answer" at the colon.
      expect(crisis.title).not.toContain(':');
      expect(crisis.description.split(/\s+/).length, crisis.description).toBeLessThanOrEqual(60);
      crisis.choices.forEach(c => expect(c.label.split(' ').length, c.label).toBeLessThanOrEqual(7));
      expect(spokenCrisis(crisis.title)).toMatch(/^the /);
    }
  });

  it('fits on the front of its card: one line of at most 15 words, 45 with every answer and both buttons, and 30 in the first turns', () => {
    const front = (c: CrisisEvent): number => wordsIn([c.title, c.short, ...c.choices.map(x => x.label), 'More Confirm answer Decide later'].join(' '));
    const boats = createBoatsInIceCrisis(match('usa'));
    for (const crisis of [...everyCrisis(), boats]) {
      expect(crisis.short, crisis.title).toBeTruthy();
      expect(wordsIn(crisis.short!), crisis.short).toBeLessThanOrEqual(15);
      expect(front(crisis), crisis.title).toBeLessThanOrEqual(45);
    }
    expect(front(boats)).toBeLessThanOrEqual(30);
  });

  it('never makes the player quarrel with itself in words', () => {
    for (const me of POWERS) expect(make(match(me), 'climate').choices.find(c => c.id === 'blame_others')!.description)
      .not.toContain(createSession(me, 1).game.factions[me].shortName);
  });
});

describe('whoever is blamed', () => {
  const OLD = ['submarine', 'aircraft', 'spy', 'incursion', 'defector', 'cyber', 'sabotage', 'climate', 'ally'];
  const NAMES: Record<string, RegExp> = {
    usa: /\bUSA\b|American/, russia: /Russia/, china: /China|Chinese/, eu: /\bEU\b|European/,
  };
  /** Everything a crisis says, and everybody it changes relations with. */
  const wordsOf = (c: CrisisEvent): string => [c.description, c.timeout?.text, ...c.choices.flatMap(x => [x.label, x.description])].join(' ');
  const blamed = (c: CrisisEvent): FactionId[] => [c.timeout?.consequences, ...c.choices.flatMap(x => [x.consequences, x.failureConsequences])]
    .flatMap(r => [...(r?.tensionChange ?? []).map(t => t.faction), ...(r?.triggerCombat ? [r.triggerCombat.attacker] : [])]);

  it('is the rival of the match, in words, leaders and effects, in 200 matches', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 200; seed++) {
      const me = POWERS[seed % 4];
      const rival = POWERS.filter(f => f !== me)[Math.floor(seed / 4) % 3];
      const game = match(me, rival, seed);
      game.zones.alaska.controller = me;
      game.zones.alaska.resources.oil = 9;
      for (const id of OLD) {
        const entry = CRISES.find(c => c.id === id)!;
        if (entry.when && !entry.when(game)) continue;
        const crisis = entry.make(game);
        const caller = callerOf(crisis.id);
        seen.add(`${id} ${rival}`);
        if (id !== 'climate' && id !== 'ally') expect(crisis.instigator, id).toBe(rival);
        expect(wordsOf(crisis), id).toMatch(NAMES[rival]);
        POWERS.filter(f => f !== rival && f !== caller).forEach(f => expect(wordsOf(crisis), `${id} ${me} ${rival}`).not.toMatch(NAMES[f]));
        blamed(crisis).filter(f => POWERS.includes(f)).forEach(f => expect([rival, caller]).toContain(f));
        const leaders = crisis.choices.flatMap(c => [c.consequences, c.failureConsequences]).flatMap(r => r?.leaderReaction?.leader ?? []);
        const known = [getLeaderForFaction(rival), caller && getLeaderForFaction(caller), 'indigenous_elder'];
        leaders.forEach(l => expect(known).toContain(l));
      }
    }
    // Every old crisis was blamed on every power, except that a friend who is the rival does not call for help.
    expect(seen.size).toBeGreaterThanOrEqual(OLD.length * 4 - 1);
  });

  it('is nobody while the player gets on with everyone, and every answer still changes something', () => {
    for (const me of POWERS) {
      const game = match(me);
      POWERS.filter(f => f !== me).forEach(f => relate(game, f, 'cooperation'));
      game.zones.alaska.controller = me;
      game.zones.alaska.resources.oil = 9;
      expect(matchRival(game)).toBeNull();
      for (const id of OLD) {
        const crisis = make(game, id);
        const caller = callerOf(crisis.id);
        expect(crisis.instigator).toBeUndefined();
        POWERS.filter(f => f !== caller).forEach(f => expect(wordsOf(crisis), id).not.toMatch(NAMES[f]));
        blamed(crisis).filter(f => POWERS.includes(f)).forEach(f => expect(f).toBe(caller));
        crisis.choices.forEach(c => {
          expect(changes(c.consequences), `${id} ${c.id}`).toBe(true);
          if (c.successChance !== undefined) expect(changes(c.failureConsequences), `${id} ${c.id}`).toBe(true);
          expect(`${c.label} ${c.description}`).not.toMatch(/undefined/);
        });
        game.activeCrisis = { ...crisis } as NonNullable<GameState['activeCrisis']>;
        applyCrisisChoice(game, crisis.choices[0].id);
        POWERS.filter(f => f !== me).forEach(f => relate(game, f, 'cooperation'));
      }
    }
  });

  it('the friend who called remembers what the player did, and an older match remembers the friend it had', () => {
    for (const [crisisId, friend] of [['crisis_ally_china_7', 'china'], ['crisis_ally_7', 'china']] as const) {
      const game = match('russia', 'usa');
      game.eventQueue = [];
      emit(game, { kind: 'crisis_resolved', actor: 'russia', title: 'x', text: '', data: { crisisId, choiceId: 'refuse', success: true, rolled: false } });
      rememberTurn(game);
      expect(game.rivalMinds![friend]!.memory.map(m => m.text)).toContain('You left it alone in a crisis');
      expect(game.rivalMinds!.usa!.memory).toEqual([]);
    }
  });
});

describe('the new crises', () => {
  it.each(POWERS)('name the rival of the match, whoever plays: %s', me => {
    for (const rival of POWERS.filter(f => f !== me)) {
      const ship = make(match(me, rival), 'arrest');
      expect(ship.instigator).toBe(rival);
      expect(ship.choices.flatMap(c => c.consequences.tensionChange ?? []).every(t => t.faction === rival)).toBe(true);
      const game = match(me, rival);
      Object.values(game.zones).forEach(z => { if (z.controller === me) z.controller = null; });
      game.zones.giuk_gap.controller = me;
      const sub = make(game, 'submarine');
      expect(sub).toMatchObject({ title: 'Rehearsal under the ice', instigator: rival, targetZone: 'giuk_gap', type: 'submarine_detected' });
    }
  });

  it('are not drawn without a fitting target', () => {
    const calm = match('usa');
    POWERS.filter(f => f !== 'usa').forEach(f => relate(calm, f, 'cooperation'));
    expect(matchRival(calm)).toBeNull();
    const arrest = CRISES.find(c => c.id === 'arrest')!;
    expect(arrest.when!(calm)).toBe(false);
    const taken = match('usa', 'russia');
    expect(arrest.when!(taken)).toBe(true);
    taken.zones.svalbard.controller = 'russia';
    expect(arrest.when!(taken)).toBe(false);
    const atSea = match('eu', 'china');
    Object.values(atSea.zones).forEach(z => { if (z.controller === 'eu') z.controller = null; });
    atSea.zones.svalbard.controller = 'eu';
    atSea.zones.north_pole.controller = 'eu';
    expect(CRISES.find(c => c.id === 'base')!.when!(atSea)).toBe(false);
  });

  it('a café on board is remembered, and nothing else is', () => {
    for (const { id } of make(match('usa', 'china'), 'arrest').choices) {
      const game = match('usa', 'china');
      game.activeCrisis = make(game, 'arrest');
      applyCrisisChoice(game, id);
      expect(cafeOnBoard(game)).toEqual(id === 'open_cafe' ? { turn: 6, owner: 'china' } : null);
    }
  });
});

describe('Greenland would like a word', () => {
  it('has four answers, Greenland itself reacts, and the old achievement can still be won', () => {
    const game = match('usa', 'russia');
    game.activeCrisis = make(game, 'greenland');
    expect(game.activeCrisis.choices.map(c => c.id)).toEqual(['support_independence', 'offer_investment', 'hospital_ship', 'now_yours']);
    game.activeCrisis.choices.forEach(c => expect(c.consequences.leaderReaction).toMatchObject({ leader: 'nielsen' }));
    applyCrisisChoice(game, 'offer_investment');
    expect(game.unlockedAchievements).toContain('arctic_investor');
  });

  it('every achievement a crisis promises exists', () => {
    everyCrisis().flatMap(c => c.choices).forEach(c => {
      if (c.consequences.achievementUnlock) expect(ACHIEVEMENTS[c.consequences.achievementUnlock]).toBeDefined();
    });
  });
});

describe('the base with no date', () => {
  /** Turns go by, and every other crisis is answered at once. Returns the turns on which the mayor wrote. */
  const mayorsLetters = (game: GameState, second: string): number[] => {
    const letters: number[] = [];
    for (; game.turn < 200; game.turn++) {
      game.activeCrisis = null;
      rollCrisis(game);
      if (!game.activeCrisis) continue;
      const crisis = game.activeCrisis as NonNullable<GameState['activeCrisis']>;
      if (crisis.type !== 'base_no_date') continue;
      letters.push(game.turn);
      expect(crisis.title).toBe('The base still has no date');
      if (second === 'timeout') {
        crisis.dueTurn = game.turn;
        stepCrisis(game);
      } else applyCrisisChoice(game, second);
    }
    return letters;
  };
  const answered = (first: string, seed = 3): GameState => {
    const game = match('usa', 'russia', seed);
    game.activeCrisis = make(game, 'base');
    applyCrisisChoice(game, first);
    return game;
  };

  it.each(['announce_again', 'give_date_late', 'hire_local_late', 'cancel_base_late', 'timeout'])('comes back once and no more, whatever is answered then: %s', second => {
    const game = answered('no_date');
    expect(baseWithoutDate(game)).toMatchObject({ since: 6 });
    const letters = mayorsLetters(game, second);
    expect(letters).toHaveLength(1);
    expect(letters[0]).toBeGreaterThanOrEqual(8);
    expect(!!baseWithoutDate(game)).toBe(second === 'announce_again' || second === 'timeout');
  });

  it.each(['give_date', 'hire_local', 'cancel_base'])('stays settled after an honest answer: %s', first => {
    const game = answered(first);
    expect(baseWithoutDate(game)).toBeNull();
    expect(mayorsLetters(game, 'announce_again')).toEqual([]);
  });

  it('costs more the second time', () => {
    const game = answered('no_date');
    const price = (c: CrisisEvent, id: string): number => c.choices.find(x => x.id === id)!.consequences.economicChange!;
    const first = make(match('usa', 'russia'), 'base');
    let again: CrisisEvent | null = null;
    for (game.turn = 9; !again; game.turn++) again = generateCrisis(game);
    expect(again.title).toBe('The base still has no date');
    expect(price(again, 'give_date_late')).toBeLessThan(price(first, 'give_date'));
    expect(price(again, 'hire_local_late')).toBeLessThan(price(first, 'hire_local'));
  });

  it('is dropped when the town belongs to somebody else', () => {
    const game = answered('no_date');
    const { zoneId } = baseWithoutDate(game)!;
    game.zones[zoneId].controller = 'russia';
    expect(mayorsLetters(game, 'announce_again')).toEqual([]);
  });
});

describe('how often', () => {
  it('no more crises than the rules say, with a base waiting or without', () => {
    let drawn = 0;
    const tries = 3000;
    const game = match('usa', 'russia');
    for (let seed = 1; seed <= tries; seed++) {
      seedRng(game, seed * 7919);
      game.track = undefined;
      game.crisisMarks = undefined;
      if (seed % 2) game.crisisMarks = { base: { zoneId: 'greenland_south', since: 1, settled: false } };
      if (generateCrisis(game)) drawn++;
    }
    expect(Math.abs(drawn / tries - RULES.events.crisisChance / 100)).toBeLessThan(0.03);
  });
});

describe('the voices behind them', () => {
  it('every reaction comes from somebody who can answer for that power', () => {
    expect(getLeaderForFaction('denmark')).toBe('nielsen');
    expect(getLeaderForFaction('denmark', 'state')).toBe('frederiksen');
    expect(getLeaderForFaction('norway', 'state')).toBe('store');
  });
});
