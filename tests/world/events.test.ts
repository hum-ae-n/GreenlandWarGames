import { describe, expect, it, vi } from 'vitest';
import { eventSeverity } from '../../src/game/difficulty';
import { drainEvents } from '../../src/game/events';
import { MAJOR_FACTIONS, RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import { getTensionBetween, setZoneController } from '../../src/game/state';
import { RANDOM_EVENTS, SCRIPTED_EVENTS, applyWorldEvent, runWorldEvents } from '../../src/game/worldEvents';
import type { WorldEvent } from '../../src/game/worldEvents';
import type { FactionId, GameState } from '../../src/types/game';
import { play } from '../news/play';

vi.setConfig({ testTimeout: 60_000 });

const NEWS = [
  'tap_closed', 'ships_in_ice', 'lease_sale', 'sanctions_waiver', 'warship_price', 'eastbound_convoy',
  'pipeline_toast', 'night_map', 'peace_prize', 'council_chair',
];
const ALL: readonly WorldEvent[] = [...RANDOM_EVENTS, ...new Set(Object.values(SCRIPTED_EVENTS))];
const event = (id: string): WorldEvent => ALL.find(e => e.id === id)!;

/** A match at the usual level, where a loss is as large as it is written. */
const board = (patch: Partial<GameState> = {}, player: FactionId = 'eu'): GameState => {
  const { game } = createSession(player, 12);
  // Nothing is at a limit, so every change can be seen.
  Object.values(game.factions).forEach(f => Object.assign(f.resources, { influencePoints: 60, economicOutput: 60, legitimacy: 60, militaryReadiness: 50 }));
  return Object.assign(game, patch);
};

const run = (id: string, game: GameState) => {
  const before = structuredClone(game);
  drainEvents(game);
  applyWorldEvent(game, event(id));
  const evt = drainEvents(game).find(e => e.kind === 'world')!;
  return {
    evt,
    delta: (f: FactionId) => Object.fromEntries((Object.entries(game.factions[f].resources) as [string, number][])
      .map(([k, v]) => [k, v - (before.factions[f].resources as unknown as Record<string, number>)[k]]).filter(([, v]) => v !== 0)),
    tension: (a: FactionId, b: FactionId) => getTensionBetween(game, a, b)!.tensionValue - getTensionBetween(before, a, b)!.tensionValue,
    melted: before.globalIceExtent - game.globalIceExtent,
  };
};

describe('ten events from the news (ISS-254)', () => {
  it('all exist, and each has one id', () => {
    NEWS.forEach(id => expect(event(id), id).toBeDefined());
    expect(new Set(ALL.map(e => e.id)).size).toBe(ALL.length);
  });

  it('close the tap', () => {
    const { delta, tension, evt } = run('tap_closed', board({}, 'china'));
    expect([delta('russia'), delta('norway'), delta('usa')]).toEqual([{ economicOutput: -12 }, { economicOutput: 10 }, { economicOutput: 8 }]);
    expect(tension('russia', 'eu')).toBe(8);
    expect(evt.text).toMatch(/Russia -12 economy.*Norway \+10 economy.*USA \+8 economy.*tension between Russia and EU \+3\.$/);
  });

  it('charge the holder for four ships in the ice and thank whoever has a fleet', () => {
    const game = board({ season: 'winter' });
    setZoneController(game, 'east_siberian', 'china');
    game.factions.canada.resources.icebreakerCapacity = 8;
    const { delta, evt } = run('ships_in_ice', game);
    expect(delta('china')).toEqual({ economicOutput: -8 });
    expect(delta('russia')).toEqual({ influencePoints: 10 });
    expect(delta('canada')).toEqual({ influencePoints: 10 });
    expect(delta('usa')).toEqual({});
    expect(evt.zoneId).toBe('east_siberian');
    // One power can do both.
    expect(run('ships_in_ice', board({ season: 'winter' })).delta('russia')).toEqual({ economicOutput: -8, influencePoints: 10 });
  });

  it('sell little oil, waive the sanctions and double the price of the ships', () => {
    const game = board();
    setZoneController(game, 'beaufort_us', 'russia');
    expect(run('lease_sale', game).delta('russia')).toEqual({ economicOutput: -6, legitimacy: 2 });
    const waiver = run('sanctions_waiver', board());
    expect([waiver.delta('russia'), waiver.delta('usa'), waiver.delta('eu')])
      .toEqual([{ economicOutput: -4 }, { legitimacy: -3 }, { influencePoints: 5 }]);
    expect(run('warship_price', board()).delta('denmark')).toEqual({ economicOutput: -12, militaryReadiness: 4 });
  });

  it('pay whoever holds the northern route for the convoy, once each', () => {
    const one = run('eastbound_convoy', board({ globalIceExtent: 60 }));
    expect(one.delta('russia')).toEqual({ economicOutput: 12 });
    expect(one.melted).toBe(1);
    const game = board({ globalIceExtent: 60 });
    setZoneController(game, 'nsr_west', 'china');
    const two = run('eastbound_convoy', game);
    expect([two.delta('russia'), two.delta('china')]).toEqual([{ economicOutput: 12 }, { economicOutput: 12 }]);
  });

  it('toast, draw a map and hand out a prize', () => {
    const toast = run('pipeline_toast', board());
    expect([toast.delta('russia'), toast.delta('china')]).toEqual([{ influencePoints: 4 }, { influencePoints: 8 }]);
    const map = run('night_map', board({}, 'russia'));
    expect([map.delta('usa'), map.tension('usa', 'eu'), map.tension('usa', 'norway')]).toEqual([{ legitimacy: -4 }, 8, 6]);
    const prize = run('peace_prize', board());
    expect([prize.delta('norway'), prize.tension('usa', 'norway')]).toEqual([{ legitimacy: 4 }, 10]);
  });

  it('change the chair for everybody and calm two different pairs', () => {
    const pairs = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const game = board();
      game.rng = createSession('eu', seed).game.rng;
      const { delta, evt } = run('council_chair', game);
      MAJOR_FACTIONS.forEach(f => expect(delta(f)).toEqual({ legitimacy: 2 }));
      const calmed = [...evt.text.matchAll(/tension between (.+?) and (\S+) -2/g)].map(m => `${m[1]}|${m[2]}`);
      expect(new Set(calmed).size).toBe(2);
      calmed.forEach(pair => pairs.add(pair));
    }
    expect(pairs.size).toBeGreaterThan(3);
  });

  it('come only when they make sense', () => {
    const fits = (id: string, game: GameState): boolean => event(id).when?.(game) ?? true;
    expect(fits('ships_in_ice', board({ season: 'summer' }))).toBe(false);
    expect(fits('eastbound_convoy', board({ globalIceExtent: 71 }))).toBe(false);
    expect([4, 5, 8, 12].map(turn => fits('peace_prize', board({ turn })))).toEqual([true, false, true, true]);
    const friends = board();
    Object.assign(getTensionBetween(friends, 'usa', 'russia')!, { tensionLevel: 'competition' });
    expect(fits('sanctions_waiver', friends)).toBe(false);
    const rivals = board();
    Object.assign(getTensionBetween(rivals, 'russia', 'china')!, { tensionLevel: 'confrontation' });
    expect(fits('pipeline_toast', rivals)).toBe(false);
  });

  it('size only the losses of the player by difficulty', () => {
    const { game } = createSession('russia', 3, { difficulty: 'commander' });
    Object.assign(game.factions.russia.resources, { economicOutput: 100 });
    expect(run('tap_closed', game).delta('russia').economicOutput).toBe(-Math.round(12 * eventSeverity(game)));
  });
});

describe('when they come', () => {
  it('no turn has more than one from the calendar, and the calendar takes the place of a draw', () => {
    expect(Object.keys(SCRIPTED_EVENTS).map(Number)).toEqual([2, 5, 9, 13, 17]);
    expect(SCRIPTED_EVENTS[2].id).toBe('tap_closed');
    let onSchedule = 0;
    let onOthers = 0;
    for (let seed = 1; seed <= 400; seed++) {
      for (const turn of [5, 6]) {
        const { game } = createSession('usa', seed);
        game.turn = turn;
        runWorldEvents(game);
        const ids = drainEvents(game).flatMap(e => (e.kind === 'world' ? [e.data.eventId] : []));
        expect(ids.length).toBeLessThanOrEqual(2);
        if (turn === 5) expect(ids[0]).toBe('council_chair');
        if (turn === 5) onSchedule += ids.length;
        else onOthers += ids.length;
      }
    }
    const { worldChance, secondWorldChance } = RULES.events;
    const second = (worldChance * secondWorldChance) / 10_000;
    expect(onOthers / 400).toBeCloseTo(worldChance / 100 + second, 0);
    expect(onSchedule / 400).toBeCloseTo(1 + second, 0);
    expect(onSchedule / 400).toBeLessThan(1.35);
  });

  it('every one of them is met in play', () => {
    const met = new Set<string>();
    for (let seed = 1; seed <= 60 && !NEWS.every(id => met.has(id)); seed++) {
      play(MAJOR_FACTIONS[seed % 4], seed, { active: false, onTurn: (_, __, events) =>
        events.forEach(e => { if (e.kind === 'world') met.add(e.data.eventId); }) });
    }
    NEWS.forEach(id => expect([...met]).toContain(id));
  });
});

describe('the words', () => {
  it('stay in the fiction: no year, no real leader and no headline-length sprawl, and what is only due says so', () => {
    ALL.forEach(({ id, name, description }) => {
      expect(description, id).toMatch(/[.!?]$/);
      expect(description.length, id).toBeLessThan(190);
      expect(`${name} ${description}`, id).not.toMatch(/\d{4}|Trump|Putin|Xi |Leyen|Frederiksen|Nielsen|Støre/);
    });
    expect(event('warship_price').description).toContain('still due');
  });

  it('do not tell the old Greenland any more (ISS-253)', () => {
    const words = ALL.map(e => `${e.name} ${e.description}`).join(' ');
    expect(words).not.toMatch(/for Asia|new mine opens|infrastructure fund|debates independence|Siberia II/i);
    expect(event('greenland_mine').description).toContain('no hole');
  });
});
