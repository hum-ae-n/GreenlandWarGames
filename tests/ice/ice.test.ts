import { describe, expect, it } from 'vitest';
import { runCommand } from '../../src/game/commands';
import { incomeForecast } from '../../src/game/forecast';
import { openFlashpoints, stepFlashpoints } from '../../src/game/flashpoints';
import {
  ICE, SEA_ROUTES, breakersNeeded, closedSeasonLine, isLockedFor, isRush, iceView, routeIncome, routeOpenedOn, shippingFactor, stepIce,
} from '../../src/game/ice';
import { checkMove, checkOperation, previewOperation } from '../../src/game/operations';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { claimProblem, checkZoneAction, zoneYield } from '../../src/game/zoneActions';
import type { FactionId, GameState, MilitaryUnitState } from '../../src/types/game';
import { playMatch } from '../engine/bots';

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];

const at = (faction: FactionId, season: GameState['season'], ice = 75, breakers?: number): GameState => {
  const { game } = createSession(faction, 5);
  game.season = season;
  game.globalIceExtent = ice;
  if (breakers !== undefined) game.factions[faction].resources.icebreakerCapacity = breakers;
  return game;
};
const locked = (state: GameState): string[] => Object.keys(state.zones).filter(id => breakersNeeded(state, id) > 0);
const unit = (state: GameState, owner: FactionId, type: string, location: string): MilitaryUnitState => {
  const u: MilitaryUnitState = {
    id: `${type}_${location}`, type, owner, location, strength: 100, experience: 20, morale: 90, status: 'ready', stealthed: false,
  } as MilitaryUnitState;
  state.militaryUnits.push(u);
  return u;
};
/** Passes one turn of the ice without the rest of the match. */
const step = (state: GameState): void => {
  stepIce(state);
  state.log = [...(state.log ?? []), ...(state.eventQueue ?? [])];
  state.eventQueue = [];
};
const next = (state: GameState): void => {
  state.turn++;
  state.season = state.season === 'summer' ? 'winter' : 'summer';
};

describe('a season that shuts the till', () => {
  const match = (modifiers: string[], season: GameState['season']): GameState => {
    const { game } = createSession('usa', 5, { modifiers });
    game.season = season;
    return game;
  };

  it('says so only while Forty days has shipping closed', () => {
    expect(closedSeasonLine(match([], 'winter'))).toBe('');
    expect(closedSeasonLine(match(['forty_days'], 'summer'))).toBe('');
    const winter = match(['forty_days'], 'winter');
    expect(closedSeasonLine(winter)).toMatch(/pays nothing/);
    expect(shippingFactor(winter, 'usa', 'bering_us')).toBe(0);
  });
});

describe('what is frozen', () => {
  it('follows the season and the ice', () => {
    expect(locked(at('usa', 'summer')).sort()).toEqual(['high_arctic_west', 'north_pole']);
    expect(locked(at('usa', 'winter')).length).toBeGreaterThan(10);
    expect(locked(at('usa', 'winter', 45)).length).toBe(0);
    let before = Infinity;
    for (const ice of [75, 70, 65, 60, 55, 50]) {
      const count = locked(at('usa', 'winter', ice)).length;
      expect(count).toBeLessThan(before);
      before = count;
    }
  });

  it('asks the same number of everyone, two for each month', () => {
    const state = at('china', 'winter');
    expect(breakersNeeded(state, 'nsr_west')).toBe(2);
    expect(breakersNeeded(state, 'nsr_east')).toBe(4);
    expect(breakersNeeded(state, 'north_pole')).toBe(10);
    expect(breakersNeeded(state, 'giuk_gap')).toBe(0);
    expect(breakersNeeded(state, 'nowhere')).toBe(0);
    expect(isLockedFor(state, 'china', 'nsr_east')).toBe(true);
    expect(isLockedFor(state, 'russia', 'nsr_east')).toBe(false);
  });

  it('says the good news first, the number before the joke, and fits on a button', () => {
    for (const breakers of [0, 3, 40]) for (const season of ['summer', 'winter'] as const) for (let turn = 1; turn <= 20; turn++) {
      const state = at('usa', season, 75, breakers);
      state.turn = turn;
      Object.keys(state.zones).forEach(id => {
        const view = iceView(state, 'usa', id);
        expect(view.level === 'open').toBe(view.text === '');
        expect(view.shut).toBe(view.needed > breakers);
        expect(view.text.length).toBeLessThanOrEqual(97);
        if (view.shut) expect(view.text).toMatch(/^Frozen (until summer|all year)\. Needs \d+ icebreakers?, you have \d+\. .+\.$/);
        else if (view.text) expect(view.text).toMatch(/^Ice, but your \d+ icebreakers are enough \(\d+ needed\)\. .+\.$/);
      });
    }
    expect(iceView(at('usa', 'winter'), 'china', 'north_pole').text).toBe('Frozen all year. Needs 10 icebreakers, China has 2.');
  });

  it('never calls a zone frozen that the player can enter', () => {
    const state = at('usa', 'winter', 75, 1);
    state.zones.kara.iceMonths = 7.5;
    expect(iceView(state, 'usa', 'kara').text).toMatch(/^Ice, but your icebreaker is enough \(1 needed\)\. /);
    expect(iceView(state, 'russia', 'north_pole').text).toBe('Ice, but Russia\'s 40 icebreakers are enough (10 needed).');
    unit(state, 'usa', 'icebreaker_combat', 'north_pole');
    expect(iceView(state, 'usa', 'north_pole')).toMatchObject({
      shut: false, text: 'Ice, but your armed icebreaker keeps it open. It is very proud.',
    });
  });
});

describe('what it stops', () => {
  it('claims, until there are enough icebreakers or it is summer', () => {
    expect(claimProblem(at('usa', 'winter'), 'usa', 'high_arctic_west')).toMatch(/^Frozen .*Needs 10 icebreakers, you have 3\./);
    expect(claimProblem(at('usa', 'winter', 75, 10), 'usa', 'high_arctic_west')).toBeNull();
    expect(claimProblem(at('usa', 'summer'), 'usa', 'high_arctic_west')).toBeNull();
  });

  it('leaves every power enough to claim on the first turn', () => {
    const least = { usa: 2, russia: 2, china: 2, eu: 2 } as Record<FactionId, number>;
    POWERS.forEach(f => {
      const state = createSession(f, 3).game;
      const free = Object.keys(state.zones).filter(id => claimProblem(state, f, id) === null);
      expect(free.length, f).toBeGreaterThanOrEqual(least[f]);
      // The ice itself takes nothing away on turn 1.
      state.zones[free[0]].iceMonths = 0;
      free.forEach(id => expect(isLockedFor(state, f, id)).toBe(false));
    });
  });

  it('lets the paper of 2026 open the door to Greenland whatever the mood', () => {
    const state = at('usa', 'summer');
    state.militaryUnits = [];
    // Norway could lend its pilots there as well.
    state.relations.filter(r => r.factions.includes('usa')).forEach(r => { r.treaties = []; });
    const relation = state.relations.find(r => r.factions.includes('usa') && r.factions.includes('denmark'))!;
    relation.tensionLevel = 'confrontation';
    relation.treaties = ['NATO Ally'];
    expect(claimProblem(state, 'usa', 'fram_strait')).not.toBeNull();
    relation.treaties = ['New York Agreement 2026'];
    expect(claimProblem(state, 'usa', 'fram_strait')).toBeNull();
  });

  it('surface fleets, and nobody else', () => {
    const state = at('usa', 'winter');
    state.zones.high_arctic_west.controller = 'usa';
    const types = ['surface_fleet', 'submarine', 'aircraft', 'icebreaker_combat', 'ground_forces'];
    const units = types.map(t => unit(state, 'usa', t, 'beaufort_us'));
    const ok = units.map(u => checkMove(state, 'usa', [u.id], 'high_arctic_west').ok);
    expect(ok).toEqual([false, true, true, true, true]);
    expect(checkMove(state, 'usa', [units[0].id], 'high_arctic_west').reason).toMatch(/^Frozen/);
    expect(checkOperation(state, 'usa', { operation: 'patrol', zoneId: 'high_arctic_west', unitIds: [units[0].id] }).ok).toBe(false);
    // Those already there may stay, dig in and leave again.
    units[0].location = 'high_arctic_west';
    expect(checkOperation(state, 'usa', { operation: 'defense', zoneId: 'high_arctic_west', unitIds: [units[0].id] }).ok).toBe(true);
    expect(checkMove(state, 'usa', [units[0].id], 'beaufort_us').ok).toBe(true);
    state.season = 'summer';
    units[0].location = 'beaufort_us';
    expect(checkMove(state, 'usa', [units[0].id], 'high_arctic_west').ok).toBe(true);
  });

  it('no attack, but the odds name the ice', () => {
    const state = at('usa', 'winter');
    state.zones.nsr_east.militaryPresence.russia = 16;
    const ship = unit(state, 'usa', 'surface_fleet', 'alaska');
    const troops = unit(state, 'usa', 'ground_forces', 'alaska');
    const order = { operation: 'invasion' as const, zoneId: 'nsr_east', unitIds: [ship.id, troops.id, 'usa_unit_0', 'usa_unit_3'] };
    const slow = checkOperation(state, 'usa', order);
    state.factions.usa.resources.icebreakerCapacity = 4;
    const free = checkOperation(state, 'usa', order);
    expect(slow.ok).toBe(true);
    expect(slow.odds).toBeLessThanOrEqual(free.odds);
    // A fight at sea has no homeland behind it, so the ice shows.
    unit(state, 'russia', 'surface_fleet', 'nsr_east');
    state.factions.usa.resources.icebreakerCapacity = 3;
    const sea = previewOperation(state, 'usa', { operation: 'intercept', zoneId: 'nsr_east', unitIds: [ship.id, 'usa_unit_0'], target: 'russia' });
    expect(sea.factors.join()).toMatch(/slowed by heavy ice/);
  });

  it('tolls and the income from shipping', () => {
    const state = at('china', 'winter');
    state.zones.nsr_east.controller = 'china';
    expect(shippingFactor(state, 'china', 'nsr_east')).toBe(0);
    expect(checkZoneAction(state, 'china', 'toll', 'nsr_east').reason).toMatch(/Needs 4 icebreakers, you have 2/);
    expect(zoneYield(state, 'china', 'toll', 'nsr_east').amount).toBe(0);
    expect(zoneYield(state, 'china', 'extract', 'nsr_east').amount).toBeGreaterThan(0);
    state.season = 'summer';
    expect(checkZoneAction(state, 'china', 'toll', 'nsr_east').ok).toBe(true);
  });
});

describe('sea routes', () => {
  /** Winters and summers with the ice at 47, from this turn on. */
  const warm = (turn = 4): GameState => {
    const state = at('usa', 'winter', 47);
    state.turn = turn;
    return state;
  };

  it('open once, one at a time and never early', () => {
    const state = warm();
    const news: string[] = [];
    for (let i = 0; i < 8; i++) {
      stepIce(state);
      news.push(...(state.eventQueue ?? []).filter(e => e.kind === 'world').map(e => `${state.turn} ${e.data.eventId} ${e.importance}`));
      state.eventQueue = [];
      next(state);
      // A cold spell later on closes nothing again.
      if (i === 5) state.globalIceExtent = 75;
    }
    expect(news).toEqual(['6 route_nsr 3', '7 route_nwp 3', '8 route_pole 3']);
    expect(SEA_ROUTES.map(r => routeOpenedOn(state, r.id))).toEqual([6, 7, 8]);
  });

  it('bring a rush that ends, and a contest on the way', () => {
    const state = warm(6);
    state.flashpoints = [];
    stepIce(state);
    expect(isRush(state, 'nsr_east')).toBe(true);
    expect(isRush(state, 'nwp_east')).toBe(false);
    stepFlashpoints(state);
    expect(openFlashpoints(state).map(f => f.zoneId).every(id => ['nsr_east', 'nsr_west'].includes(id))).toBe(true);
    expect(openFlashpoints(state)).toHaveLength(1);
    const until = 6 + ICE.routes.rushTurns;
    state.turn = until;
    expect(isRush(state, 'nsr_east')).toBe(true);
    state.turn = until + 1;
    expect(isRush(state, 'nsr_east')).toBe(false);
  });

  it('do not disturb a contest that is running', () => {
    const state = warm(6);
    stepFlashpoints(state);
    const running = openFlashpoints(state).map(f => f.id);
    expect(running).toHaveLength(1);
    stepIce(state);
    stepFlashpoints(state);
    expect(openFlashpoints(state).map(f => f.id)).toEqual(running);
  });

  it('pay the holder more, and a partner of the holder something', () => {
    const state = warm(7);
    const before = zoneYield(state, 'russia', 'toll', 'nsr_east').amount;
    state.routesOpened = { nsr: 6, nwp: 6 };
    expect(zoneYield(state, 'russia', 'toll', 'nsr_east').amount).toBeGreaterThan(before);
    // The USA has papers with Canada, Russia has none and holds its own route anyway.
    expect(routeIncome(state, 'usa')).toBe(ICE.routes.partnerIncome);
    expect(routeIncome(state, 'russia')).toBe(0);
    expect(routeIncome(state, 'norway')).toBe(0);
  });
});

describe('what orders do to the ice', () => {
  it('extraction melts, whoever does it, and is counted once', () => {
    const state = at('usa', 'winter', 60);
    const drill = (actor: FactionId): void => {
      state.log!.push({
        id: `${actor}${state.turn}`, turn: state.turn, actor, scope: 'you', kind: 'zone_action', importance: 1, title: '', text: '',
        zoneId: 'alaska', data: { actionId: 'extract' },
      });
    };
    state.turn = 10;
    drill('usa');
    drill('russia');
    step(state);
    // The rivals act after the ice, so theirs shows a turn later.
    expect(state.globalIceExtent).toBeCloseTo(60 - ICE.orders.extract, 5);
    state.turn = 11;
    step(state);
    expect(state.globalIceExtent).toBeCloseTo(60 - 2 * ICE.orders.extract, 5);
    state.turn = 12;
    step(state);
    expect(state.globalIceExtent).toBeCloseTo(60 - 2 * ICE.orders.extract, 5);
  });

  it('a summer of restraint gives a little back, but never more than there was', () => {
    const state = at('eu', 'summer', 60);
    state.turn = 9;
    step(state);
    expect(state.globalIceExtent).toBeGreaterThan(60);
    state.globalIceExtent = 75;
    step(state);
    expect(state.globalIceExtent).toBe(75);
  });

  it('a match of drilling ends at least six points below a careful one', () => {
    const finish = (seed: number, drill: boolean): number => {
      let session: GameSession = createSession('russia', seed);
      for (let i = 0; i < 40 && !session.game.outcome; i++) {
        const crisis = session.game.activeCrisis;
        for (const c of crisis?.choices ?? []) {
          const answer = runCommand(session, { type: 'resolve_crisis', choiceId: c.id });
          if (answer.ok) { ({ session } = answer); break; }
        }
        if (session.game.nuclearPrompt) ({ session } = runCommand(session, { type: 'resolve_nuclear', choice: 'deescalate' }));
        if (drill) Object.values(session.game.zones).filter(z => z.controller === 'russia').forEach(z => {
          ({ session } = runCommand(session, { type: 'zone_action', actionId: 'extract', zoneId: z.id }));
        });
        ({ session } = runCommand(session, { type: 'end_turn' }));
      }
      expect(session.game.outcome?.type).not.toBe('climate_catastrophe');
      return session.game.globalIceExtent;
    };
    const seeds = [1, 2, 3, 4];
    const gap = seeds.reduce((sum, s) => sum + finish(s, false) - finish(s, true), 0) / seeds.length;
    expect(gap).toBeGreaterThanOrEqual(6);
  }, 120_000);
});

describe('whole matches', () => {
  it('open at least two routes in most of them, in different turns', () => {
    const runs = Array.from({ length: 12 }, (_, i) => playMatch(POWERS[i % 4], 700 + i, 'competent').session.game);
    const opened = runs.map(g => Object.values(g.routesOpened ?? {}));
    expect(opened.filter(t => t.length >= 2).length).toBeGreaterThanOrEqual(8);
    opened.forEach(turns => {
      expect(new Set(turns).size).toBe(turns.length);
      turns.forEach(t => expect(t).toBeGreaterThanOrEqual(ICE.routes.fromTurn));
    });
    const free = runs.map(g => Object.values(g.turnHistory![Math.min(9, g.turnHistory!.length - 1)].owners).filter(o => !o).length);
    expect(free.reduce((a, b) => a + b, 0) / free.length).toBeLessThanOrEqual(2);
  }, 120_000);

  it('go on from a save made before there was any of this', () => {
    const { session } = playMatch('eu', 41, 'competent', { untilTurn: 12 });
    const old = structuredClone(session);
    delete old.game.routesOpened;
    const run = playMatch('eu', 41, 'competent', { from: old });
    expect(run.session.game.outcome).not.toBeNull();
    expect(run.problems).toEqual([]);
  }, 60_000);

  it('forecast the income of a turn on which the ice moves', () => {
    const session = createSession('russia', 9);
    session.game.turn = 8;
    session.game.season = 'winter';
    session.game.globalIceExtent = 60;
    const forecast = incomeForecast(session);
    const { events } = runCommand(session, { type: 'end_turn' });
    expect(events.some(e => e.kind === 'world' && e.data.eventId === 'route_nsr')).toBe(true);
    const income = events.find(e => e.kind === 'income' && e.title.startsWith('Income'));
    expect(income?.kind === 'income' && income.data.delta.economicOutput).toBeTypeOf('number');
    expect(forecast.economicOutput).toBeGreaterThan(0);
  });

  it('add up with the modifiers for a warmer and a colder Arctic', () => {
    const thaw = createSession('usa', 2, { modifiers: ['early_thaw'] }).game;
    const winter = createSession('usa', 2, { modifiers: ['long_winter'] }).game;
    const usual = createSession('usa', 2).game;
    expect(locked({ ...thaw, season: 'winter' }).length).toBeLessThan(locked({ ...usual, season: 'winter' }).length);
    expect(locked({ ...winter, season: 'winter' }).length).toBeGreaterThan(locked({ ...usual, season: 'winter' }).length);
    [thaw, winter].forEach(state => {
      expect(Object.keys(state.zones).filter(id => claimProblem(state, 'usa', id) === null).length).toBeGreaterThanOrEqual(2);
    });
  });
});
