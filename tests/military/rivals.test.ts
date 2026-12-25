import { describe, expect, it, vi } from 'vitest';
import { ZONES } from '../../src/data/zones';
import type { CommandPreview } from '../../src/game/session';
import type { FactionId, GameState } from '../../src/types/game';

/** Every order a rival gives is checked again here, by the same rules the player's orders pass. */
const { audit, guard } = vi.hoisted(() => {
  const log = { illegal: [] as string[], orders: 0 };
  const wrap = <A extends unknown[]>(
    name: string,
    check: (state: GameState, actor: FactionId, ...args: A) => CommandPreview,
    perform: (state: GameState, actor: FactionId, ...args: A) => void,
  ) => (state: GameState, actor: FactionId, ...args: A): void => {
    const verdict = check(state, actor, ...args);
    const player = state.playerFaction;
    const points = state.actionPoints?.[actor] ?? 3;
    log.orders++;
    if (!verdict.ok) log.illegal.push(`turn ${state.turn} ${actor} ${name} ${JSON.stringify(args)}: ${verdict.reason}`);
    if (actor === player) log.illegal.push(`${name} was given in the player's name`);
    perform(state, actor, ...args);
    if ((state.actionPoints?.[actor] ?? 3) !== points - verdict.cost.ap) log.illegal.push(`${name} did not cost ${verdict.cost.ap} points`);
    if (state.playerFaction !== player) log.illegal.push(`${name} changed the player`);
  };
  return { audit: log, guard: wrap };
});

vi.mock('../../src/game/operations', async load => {
  const real = await load<typeof import('../../src/game/operations')>();
  return {
    ...real,
    performOperation: guard('operation', real.checkOperation, real.performOperation),
    performBuild: guard('build', real.checkBuild, real.performBuild),
    performMove: guard('move', real.checkMove, real.performMove),
  };
});
vi.mock('../../src/game/zoneActions', async load => {
  const real = await load<typeof import('../../src/game/zoneActions')>();
  return { ...real, performZoneAction: guard('zone action', real.checkZoneAction, real.performZoneAction) };
});
vi.mock('../../src/game/actions', async load => {
  const real = await load<typeof import('../../src/game/actions')>();
  return { ...real, performPolicy: guard('policy', real.checkPolicy, real.performPolicy) };
});

import { AI_PROFILES, FIRST_WAR_TURN, runRivals } from '../../src/game/ai';
import { drainEvents } from '../../src/game/events';
import type { GameEvt } from '../../src/game/events';
import { tickMilitary } from '../../src/game/operations';
import { RULES } from '../../src/game/rules';
import { setZoneController } from '../../src/game/state';
import { newGame, nextTurn } from './helpers';

const MAJORS: FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** The rivals' half of a match against a player who does nothing, with a plain income. */
const play = (player: FactionId, seed: number, turns: number, each: (state: GameState, events: GameEvt[]) => void): GameState => {
  const state = newGame(player, seed);
  for (let i = 0; i < turns; i++) {
    runRivals(state);
    tickMilitary(state);
    Object.values(state.factions).forEach(f => {
      const zones = Object.values(state.zones).filter(z => z.controller === f.id).length;
      f.resources.economicOutput = Math.min(RULES.economyCap, f.resources.economicOutput + 10 + zones * 6);
      f.resources.influencePoints = Math.min(RULES.influenceCap, f.resources.influencePoints + 15);
    });
    each(state, drainEvents(state));
    nextTurn(state);
  }
  return state;
};

describe('rival profiles (ISS-042)', () => {
  it('only name zones that exist', () => {
    Object.values(AI_PROFILES).forEach(p => p.expansionTargets.forEach(id => expect(ZONES[id], id).toBeDefined()));
  });
});

describe('rivals play by the player\'s rules (ISS-043, ISS-142)', () => {
  it('give no illegal order in 240 seeded turns and never leave broken numbers', () => {
    for (let seed = 1; seed <= 12; seed++) {
      play(MAJORS[seed % 4], seed, 20, state => {
        Object.values(state.factions).forEach(f => {
          Object.entries(f.resources).forEach(([key, value]) => {
            expect(value, `${f.id} ${key}`).toBeGreaterThanOrEqual(0);
            expect(Number.isFinite(value)).toBe(true);
          });
          const held = Object.values(state.zones).filter(z => z.controller === f.id).map(z => z.id).sort();
          expect([...f.controlledZones].sort()).toEqual(held);
        });
        Object.values(state.actionPoints ?? {}).forEach(ap => expect(ap).toBeGreaterThanOrEqual(0));
        state.militaryUnits.forEach(u => {
          expect(Number.isInteger(u.strength) && u.strength >= 0 && u.strength <= 100).toBe(true);
          expect(ZONES[u.location]).toBeDefined();
        });
      });
    }
    expect(audit.illegal).toEqual([]);
    expect(audit.orders).toBeGreaterThan(1000);
  }, 120_000);

  it('keep to three action points and act more than twice when they can (ISS-044)', () => {
    let three = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const state = newGame('usa', seed);
      runRivals(state);
      (['russia', 'china', 'eu'] as const).forEach(f => {
        expect(state.actionPoints?.[f] ?? 3).toBeGreaterThanOrEqual(0);
        if (state.actionPoints?.[f] === 0) three++;
      });
    }
    expect(three).toBeGreaterThan(20);
  });

  it('are the same for the same seed', () => {
    const story = (seed: number): string => {
      const lines: string[] = [];
      play('usa', seed, 8, (_, events) => lines.push(...events.map(e => e.title)));
      return lines.join('\n');
    };
    expect(story(9)).toBe(story(9));
    expect(story(9)).not.toBe(story(10));
  });
});

describe('rival behaviour', () => {
  it('opens in at least three different ways for each major (ISS-045)', () => {
    MAJORS.forEach(player => {
      const openings = new Map<FactionId, Set<string>>();
      for (let seed = 1; seed <= 200; seed++) {
        const state = newGame(player, seed);
        runRivals(state);
        MAJORS.filter(f => f !== player).forEach(f => {
          const moves = state.eventQueue!.filter(e => e.actor === f)
            .map(e => `${e.kind}:${'actionId' in e.data ? e.data.actionId : ''}:${e.zoneId ?? e.target ?? ''}`).join(' ');
          openings.set(f, (openings.get(f) ?? new Set()).add(moves));
        });
      }
      openings.forEach((set, f) => expect(set.size, `${f} against ${player}`).toBeGreaterThanOrEqual(3));
    });
  }, 120_000);

  it('fills the empty zones by turn 10 (ISS-046)', () => {
    let open = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const state = play(MAJORS[seed % 4], seed, 9, () => {});
      open += Object.values(state.zones).filter(z => z.controller === null).length;
    }
    expect(open / 40).toBeLessThanOrEqual(2);
  }, 120_000);

  it('keeps the peace on turns 1 and 2, and fights a sensible number of battles after that', () => {
    let battles = 0;
    let odds = 0;
    const pairs = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      play(MAJORS[seed % 4], seed, 20, (state, events) => {
        events.forEach(e => {
          if (e.kind !== 'battle') return;
          expect(state.turn).toBeGreaterThanOrEqual(FIRST_WAR_TURN);
          battles++;
          odds += e.data.odds;
          // An ultimatum may be sent with a weaker hand than any other attack, and is a bluff more often for it.
          expect(e.data.odds).toBeGreaterThan(35);
          pairs.add(`${e.data.attacker}>${e.data.defender}`);
        });
      });
    }
    expect(battles / 40).toBeGreaterThanOrEqual(3);
    expect(battles / 40).toBeLessThanOrEqual(10);
    expect(pairs.size).toBeGreaterThan(5);
    expect(odds / battles).toBeLessThan(97);
  }, 120_000);

  it('reports every battle of a turn, each with its own data (ISS-036)', () => {
    let most = 0;
    for (let seed = 1; seed <= 40 && most < 2; seed++) {
      play('eu', seed, 20, (_, events) => {
        const fights = events.filter(e => e.kind === 'battle');
        most = Math.max(most, fights.length);
        expect(new Set(fights.map(e => e.id)).size).toBe(fights.length);
      });
    }
    expect(most).toBeGreaterThanOrEqual(2);
  }, 120_000);

  it('lets China build once it holds a zone', () => {
    let built = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const state = newGame('usa', seed);
      setZoneController(state, 'lomonosov_ridge', 'china');
      for (let i = 0; i < 6; i++) {
        runRivals(state);
        built += drainEvents(state).filter(e => e.kind === 'build' && e.actor === 'china').length;
        nextTurn(state);
      }
    }
    expect(built).toBeGreaterThan(5);
  }, 60_000);
});
