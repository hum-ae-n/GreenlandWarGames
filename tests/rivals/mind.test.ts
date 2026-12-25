import { describe, expect, it } from 'vitest';
import { runRivals } from '../../src/game/ai';
import { runCommand } from '../../src/game/commands';
import { drainEvents, emit } from '../../src/game/events';
import type { GameEvt } from '../../src/game/events';
import { performOperation } from '../../src/game/operations';
import {
  HIDDEN_AGENDAS, announceReaction, chooseIntents, ensureMinds, grievance, rememberTurn, rivalView, worstSlight,
} from '../../src/game/rivalMind';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { setZoneController } from '../../src/game/state';
import { MAJOR_POWERS } from '../../src/game/victory';
import type { FactionId, GameState } from '../../src/types/game';
import { addUnit, eventsOf, newGame, nextTurn } from '../military/helpers';

const endTurn = (session: GameSession): { session: GameSession; events: GameEvt[] } => {
  const result = runCommand(session, { type: 'end_turn' });
  expect(result.reason).toBeUndefined();
  return result;
};

/** What a rival did to the player in these events, apart from words. */
const againstPlayer = (events: GameEvt[], by: FactionId, me: FactionId): GameEvt[] => events.filter(e =>
  e.actor === by && e.target === me && (
    e.kind === 'battle' || e.kind === 'threat'
    || (e.kind === 'zone_action' && ['pressure', 'patrol', 'blockade'].includes(e.data.actionId))
    || (e.kind === 'policy' && ['diplomatic_protest', 'naval_patrol', 'military_exercise', 'show_of_force'].includes(e.data.actionId))));

describe('agendas (ISS-107)', () => {
  it('gives every rival one public agenda that never changes and a hidden one drawn from the seed', () => {
    const drawn = new Map<FactionId, Set<string>>();
    for (let seed = 1; seed <= 120; seed++) {
      const me = MAJOR_POWERS[seed % 4];
      const { game } = createSession(me, seed);
      expect(game.rivalMinds![me]).toBeUndefined();
      MAJOR_POWERS.filter(f => f !== me).forEach(f => {
        const mind = game.rivalMinds![f]!;
        drawn.set(f, (drawn.get(f) ?? new Set()).add(mind.hiddenAgenda.id));
        expect(mind.publicAgenda).toEqual(createSession(me, seed + 1).game.rivalMinds![f]!.publicAgenda);
        expect(mind.hiddenAgenda).toEqual(createSession(me, seed).game.rivalMinds![f]!.hiddenAgenda);
        for (const { name, text } of [mind.publicAgenda, mind.hiddenAgenda]) {
          expect(name.length).toBeGreaterThan(3);
          expect(text).toMatch(/^[A-Z].*\.$/);
          expect(text).not.toMatch(/undefined|\{/);
        }
      });
    }
    expect(HIDDEN_AGENDAS.length).toBeGreaterThanOrEqual(8);
    drawn.forEach((ids, f) => expect(ids.size, f).toBeGreaterThanOrEqual(6));
  }, 60_000);

  it('is kept when drawn again', () => {
    const { game } = createSession('usa', 5);
    const before = JSON.stringify(game.rivalMinds);
    ensureMinds(game);
    expect(JSON.stringify(game.rivalMinds)).toBe(before);
  });
});

describe('memory (ISS-107)', () => {
  const minded = (me: FactionId = 'usa'): GameState => {
    const state = newGame(me);
    ensureMinds(state);
    return state;
  };
  const captured = (state: GameState, by: FactionId, from: FactionId, zoneId: string): void => {
    setZoneController(state, zoneId, by);
    emit(state, { kind: 'capture', actor: by, target: from, zoneId, title: 'x', text: 'x', data: { previousOwner: from } });
  };

  it('holds a lost homeland as the heaviest slight, wants it back, and lets go when it has it', () => {
    const state = minded();
    captured(state, 'usa', 'russia', 'chukchi_ru');
    rememberTurn(state);
    const [memory] = state.rivalMinds!.russia!.memory;
    expect(memory).toMatchObject({ about: 'usa', kind: 'slight', weight: 3, text: 'You took Chukchi Sea (RU), part of its homeland' });
    expect(memory.effect).toMatch(/offers you no treaty/);
    expect(worstSlight(state, 'russia', 'usa')).toBe(3);
    setZoneController(state, 'chukchi_ru', 'russia');
    drainEvents(state);
    nextTurn(state);
    rememberTurn(state);
    expect(state.rivalMinds!.russia!.memory).toEqual([]);
  });

  it('keeps five at most, newest first, and fades with time', () => {
    const state = minded('eu');
    const pressure = (zoneId: string): void => emit(state, {
      kind: 'zone_action', actor: 'eu', target: 'usa', zoneId, title: 'x', text: 'x', data: { actionId: 'pressure' },
    });
    for (const zone of ['alaska', 'beaufort_us', 'bering_us']) { pressure(zone); }
    rememberTurn(state);
    drainEvents(state);
    nextTurn(state);
    captured(state, 'eu', 'usa', 'alaska');
    captured(state, 'russia', 'usa', 'bering_us');
    captured(state, 'china', 'usa', 'beaufort_us');
    rememberTurn(state);
    const { memory } = state.rivalMinds!.usa!;
    expect(memory).toHaveLength(5);
    memory.slice(1).forEach((m, i) => expect(m.turn).toBeLessThanOrEqual(memory[i].turn));
    expect(memory.filter(m => m.weight === 3)).toHaveLength(3);
    const heavy = grievance(state, 'usa', 'eu');
    drainEvents(state);
    for (let i = 0; i < 25; i++) {
      nextTurn(state);
      rememberTurn(state);
      expect(grievance(state, 'usa', 'eu')).toBeLessThanOrEqual(heavy);
    }
    expect(state.rivalMinds!.usa!.memory).toEqual([]);
  });

  it('tells the player of a public quarrel between rivals, and not of a private one', () => {
    const state = minded('usa');
    state.militaryUnits = [];
    captured(state, 'china', 'russia', 'laptev');
    emit(state, { kind: 'zone_action', actor: 'eu', target: 'russia', zoneId: 'kara', title: 'x', text: 'x', data: { actionId: 'pressure' } });
    rememberTurn(state);
    expect(state.rivalMinds!.russia!.memory).toHaveLength(2);
    expect(rivalView(state, 'russia').memory.map(m => m.about)).toEqual(['china']);
  });

  it('never blames anyone for a campaign that was not traced', () => {
    const state = minded('usa');
    emit(state, { kind: 'policy', actor: 'usa', target: 'russia', title: 'x', text: 'x', data: { actionId: 'influence_campaign', accepted: true } });
    rememberTurn(state);
    expect(state.rivalMinds!.russia!.memory).toEqual([]);
  });
});

describe('reactions (ISS-107)', () => {
  it('answers a captured zone within the turn, in words and in deeds', () => {
    let more = 0;
    let answered = 0;
    let fought = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const start = createSession('usa', seed);
      start.game.militaryUnits = start.game.militaryUnits.filter(u => u.owner !== 'russia' || u.location !== 'chukchi_ru');
      start.game.homeReserves = { chukchi_ru: 0 };
      (['ground_forces', 'aircraft', 'aircraft', 'surface_fleet'] as const).forEach(t => addUnit(start.game, 'usa', t, 'alaska'));
      const calm = endTurn(structuredClone(start)).events;
      const unitIds = start.game.militaryUnits.filter(u => u.owner === 'usa').map(u => u.id);
      const strike = runCommand(start, { type: 'operation', operation: 'invasion', zoneId: 'chukchi_ru', unitIds });
      if (strike.session.game.zones.chukchi_ru.controller !== 'usa') continue;
      fought++;
      const { session, events } = endTurn(strike.session);
      const words = events.filter(e => e.kind === 'reaction' && e.actor === 'russia');
      expect(words).toHaveLength(1);
      expect(words[0]).toMatchObject({ target: 'usa', data: { by: 'russia', mood: 'angry', cause: 'You took Chukchi Sea (RU), part of its homeland' } });
      expect(rivalView(session.game, 'russia').memory[0]).toMatchObject({ about: 'usa', weight: 3 });
      const deeds = againstPlayer(events, 'russia', 'usa').length;
      if (deeds > 0) answered++;
      more += deeds - againstPlayer(calm, 'russia', 'usa').length;
    }
    expect(fought).toBeGreaterThan(25);
    expect(answered / fought).toBeGreaterThan(0.9);
    expect(more / fought).toBeGreaterThan(0.5);
  }, 60_000);

  it('answers a sanction within the turn, in words and in deeds', () => {
    let more = 0;
    let answered = 0;
    const matches = 40;
    for (let seed = 1; seed <= matches; seed++) {
      const start = createSession('usa', seed);
      const calm = endTurn(structuredClone(start)).events;
      const order = runCommand(start, { type: 'impose_sanction', sanctionType: 'trade_embargo', target: 'russia' });
      expect(order.ok, order.reason).toBe(true);
      const { events } = endTurn(order.session);
      expect(events.filter(e => e.kind === 'reaction' && e.actor === 'russia')).toMatchObject([{ data: { mood: 'angry', cause: 'You imposed sanctions on it' } }]);
      const deeds = againstPlayer(events, 'russia', 'usa').length;
      if (deeds > 0) answered++;
      more += deeds - againstPlayer(calm, 'russia', 'usa').length;
    }
    expect(answered / matches).toBeGreaterThan(0.9);
    expect(more / matches).toBeGreaterThan(0.5);
  }, 60_000);

  it('says at most one thing per rival and two in all', () => {
    const state = newGame('usa', 4);
    ensureMinds(state);
    const force = (['ground_forces', 'aircraft', 'aircraft', 'surface_fleet'] as const).map(t => addUnit(state, 'usa', t, 'alaska'));
    performOperation(state, 'usa', { operation: 'strike', unitIds: [force[1].id], zoneId: 'chukchi_ru' });
    for (const target of ['russia', 'china', 'eu'] as const) {
      emit(state, { kind: 'policy', actor: 'usa', target, title: 'x', text: 'x', data: { actionId: 'show_of_force', accepted: true } });
      emit(state, { kind: 'zone_action', actor: 'usa', target, zoneId: 'kara', title: 'x', text: 'x', data: { actionId: 'pressure' } });
    }
    runRivals(state);
    const words = eventsOf(state, 'reaction');
    expect(words).toHaveLength(2);
    expect(new Set(words.map(e => e.actor)).size).toBe(2);
    expect(words.map(e => e.actor)).toContain('russia');
  });
});

describe('how it sounds (ISS-278)', () => {
  const memory = (weight: number, kind: 'slight' | 'favour') => ({
    id: 'm', turn: 3, about: 'usa' as FactionId, kind, weight, text: 'You campaigned against it in Laptev Sea', effect: 'Slightly quicker to move against you.',
  });

  it('every power has three voices or more, and each names the deed and the place', () => {
    const { game } = createSession('usa', 3);
    const everything = new Set<string>();
    for (const by of MAJOR_POWERS) {
      const voices = new Set<string>();
      for (const [mood, kind] of [['angry', 'slight'], ['pleased', 'favour']] as const) for (const weight of [1, 2, 3]) for (game.turn = 2; game.turn < 8; game.turn++) {
        game.eventQueue = [];
        announceReaction(game, { by, mood, memory: memory(weight, kind) });
        const { title } = game.eventQueue![0];
        expect(title).toMatch(/: you campaigned against it in Laptev Sea$/);
        expect(title.startsWith(game.factions[by].shortName) || title.startsWith(`The ${game.factions[by].shortName}`)).toBe(true);
        if (weight === 1 && mood === 'angry') voices.add(title);
        everything.add(title);
      }
      expect(voices.size, by).toBeGreaterThanOrEqual(3);
    }
    expect(everything.size).toBe(MAJOR_POWERS.length * 12);
  });

  it('a memory says first what it does and then how it feels, in the voice of whoever remembers', () => {
    const game = newGame('usa');
    ensureMinds(game);
    game.eventQueue = [];
    for (const target of ['russia', 'china', 'eu'] as FactionId[])
      emit(game, { kind: 'policy', actor: 'usa', target, title: 'x', text: '', data: { actionId: 'show_of_force', accepted: true } });
    rememberTurn(game);
    const effects = (['russia', 'china', 'eu'] as FactionId[]).map(f => rivalView(game, f).memory[0].effect);
    effects.forEach(e => expect(e).toMatch(/^Slightly quicker to move against you\. [A-Z].+\.$/));
    expect(new Set(effects).size).toBe(3);
  });

  it('notice on a treaty is remembered', () => {
    const game = newGame('usa');
    ensureMinds(game);
    game.eventQueue = [];
    emit(game, { kind: 'policy', actor: 'usa', target: 'eu', title: 'x', text: '', data: { actionId: 'give_notice', accepted: true } });
    rememberTurn(game);
    expect(rivalView(game, 'eu').memory[0]).toMatchObject({ kind: 'slight', text: 'You gave notice on a treaty with it' });
  });
});

describe('visible intent (ISS-108)', () => {
  it('is rough without intelligence, exact with it, and exact in plain sight', () => {
    let rough = 0;
    let exact = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const session = createSession('usa', seed);
      (['russia', 'china', 'eu'] as const).forEach(by => {
        const truth = session.game.rivalMinds![by]!.intent;
        const { intent } = rivalView(session.game, by);
        if (!truth || !intent) return;
        if (intent.detail === 'exact') {
          exact++;
          expect(intent.text).toBe(truth.text);
          return;
        }
        rough++;
        expect(intent.zoneId).toBeUndefined();
        expect(intent.target).toBeUndefined();
        if (truth.zoneId) expect(intent.text).not.toContain(session.game.zones[truth.zoneId].name);
        const spied = runCommand(session, { type: 'policy', actionId: 'intelligence_gathering', target: by });
        expect(spied.ok, spied.reason).toBe(true);
        expect(rivalView(spied.session.game, by).intent).toMatchObject({ detail: 'exact', text: truth.text });
      });
    }
    expect(rough).toBeGreaterThan(20);
    expect(exact).toBeGreaterThan(20);
  });

  it('gives up the hidden agenda on the second report', () => {
    const session = createSession('usa', 8);
    session.game.factions.usa.resources.influencePoints = 200;
    expect(rivalView(session.game, 'russia').hiddenAgenda).toBeNull();
    const once = runCommand(session, { type: 'zone_action', actionId: 'intel', zoneId: 'kara' }).session;
    expect(rivalView(once.game, 'russia').hiddenAgenda).toBeNull();
    const twice = runCommand(once, { type: 'zone_action', actionId: 'intel', zoneId: 'laptev' }).session;
    expect(rivalView(twice.game, 'russia').hiddenAgenda).toEqual(session.game.rivalMinds!.russia!.hiddenAgenda);
    let later = twice;
    for (let i = 0; i < 3; i++) {
      later.game.activeCrisis = null;
      later.game.nuclearPrompt = null;
      later = endTurn(later).session;
    }
    expect(later.game.rivalMinds!.russia!.revealed).toBe(true);
  });

  it('says why when a shown move does not come', () => {
    const session = createSession('usa', 1);
    const by = (['russia', 'china', 'eu'] as const).find(f => session.game.rivalMinds![f]!.intent?.move?.startsWith('claim|'))!;
    const { zoneId } = session.game.rivalMinds![by]!.intent!;
    setZoneController(session.game, zoneId!, 'norway');
    const { events } = endTurn(session);
    const [change] = events.filter(e => e.kind === 'intent' && e.actor === by);
    expect(change).toMatchObject({ target: 'usa', data: { by, status: 'changed' } });
    expect(change.text).toMatch(/got (there|to .+) first/);
  });
});

describe('matches saved in round 2', () => {
  it('get agendas and intents and play on', () => {
    const old = createSession('usa', 12);
    delete old.game.rivalMinds;
    delete old.game.difficulty;
    delete old.game.homeReserves;
    delete old.game.brokenTreaties;
    expect(rivalView(old.game, 'russia')).toMatchObject({ publicAgenda: null, memory: [], intent: null });
    const { session } = endTurn(old);
    expect(session.game.turn).toBe(2);
    (['russia', 'china', 'eu'] as const).forEach(f => expect(rivalView(session.game, f).publicAgenda).not.toBeNull());
  });

  it('survives running the parts on their own', () => {
    const state = newGame('china');
    runRivals(state);
    rememberTurn(state);
    nextTurn(state);
    chooseIntents(state);
    expect(state.rivalMinds!.usa!.intent).toBeDefined();
  });
});
