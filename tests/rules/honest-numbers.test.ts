import { describe, expect, it } from 'vitest';
import type { FactionId, GameState, TensionLevel } from '../../src/types/game';
import { runCommand } from '../../src/game/commands';
import { ACHIEVEMENTS, tensionHeat, tensionPercent, tensionStep } from '../../src/game/drama';
import { drainEvents } from '../../src/game/events';
import { incomeForecast } from '../../src/game/forecast';
import { trackOf } from '../../src/game/history';
import { RULES } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { getTensionBetween, updateTension } from '../../src/game/state';
import { resolveTurn } from '../../src/game/turns';
import { MAJOR_POWERS, goalProgress, leadingGoal } from '../../src/game/victory';
import { RANDOM_EVENTS, SCRIPTED_EVENTS } from '../../src/game/worldEvents';
import { playMatch } from '../engine/bots';

const LEVELS: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

describe('one tension scale (ISS-158)', () => {
  const now = (g: GameState): number => {
    const r = getTensionBetween(g, 'usa', 'russia')!;
    return tensionPercent(r.tensionLevel, r.tensionValue);
  };

  it('runs from 0 to 100 and does not jump where the level changes', () => {
    expect(tensionPercent('cooperation', 0)).toBe(0);
    expect(tensionPercent('conflict', 100)).toBe(100);
    LEVELS.slice(1).forEach((level, i) => expect(tensionPercent(level, 50)).toBe(tensionPercent(LEVELS[i], 100)));
  });

  it('never falls when things get worse, nor rises when they get better, over every level change', () => {
    for (const step of [1, 3, 7, 15, 40, 60]) {
      const { game } = createSession('usa', 1);
      Object.assign(getTensionBetween(game, 'usa', 'russia')!, { tensionLevel: 'cooperation', tensionValue: 0 });
      const seen = new Set<TensionLevel>();
      for (let i = 0, last = now(game); i < 320 / step + 10; i++) {
        updateTension(game, 'usa', 'russia', step);
        expect(now(game)).toBeGreaterThanOrEqual(last);
        last = now(game);
        seen.add(getTensionBetween(game, 'usa', 'russia')!.tensionLevel);
      }
      expect(now(game)).toBe(100);
      for (let i = 0, last = now(game); i < 320 / step + 10; i++) {
        updateTension(game, 'usa', 'russia', -step);
        expect(now(game)).toBeLessThanOrEqual(last);
        last = now(game);
        seen.add(getTensionBetween(game, 'usa', 'russia')!.tensionLevel);
      }
      expect(now(game)).toBe(0);
      expect(seen.size).toBe(5);
      drainEvents(game).filter(e => e.kind === 'tension').forEach(e => expect(e.text).toMatch(/is now \d+ of 100/));
    }
  });

  it('names the same number as the cause of a nuclear alert', () => {
    const s = createSession('usa', 5);
    Object.assign(getTensionBetween(s.game, 'usa', 'russia')!, { tensionLevel: 'conflict', tensionValue: 90 });
    (['russia', 'china', 'eu'] as FactionId[]).forEach(f => { s.game.actionPoints = { ...s.game.actionPoints, [f]: 0 }; });
    resolveTurn(s);
    const alert = drainEvents(s.game).find(e => e.kind === 'nuclear')!;
    const r = getTensionBetween(s.game, 'usa', 'russia')!;
    expect(alert.text).toContain(`tension ${tensionPercent(r.tensionLevel, r.tensionValue)} of 100`);
  });

  it('shows every change, however small', () => {
    expect([tensionStep(0), tensionStep(1), tensionStep(-1), tensionStep(15), tensionStep(-60)]).toEqual([0, 1, -1, 5, -20]);
    expect(tensionHeat('crisis', 50)).toBe(tensionHeat('confrontation', 100));
  });
});

describe('crisis results (ISS-157)', () => {
  const answer = (extra: object): ReturnType<typeof runCommand>['events'][number] => {
    const s = createSession('usa', 3);
    s.game.activeCrisis = {
      id: 'c', type: 'test', title: 'Oil on the water', description: '', urgency: 'urgent', turnsToRespond: 1,
      choices: [{ id: 'x', label: 'Send a tug', description: '', consequences: { economicChange: -10 }, ...extra }],
    };
    return runCommand(s, { type: 'resolve_crisis', choiceId: 'x' }).events.find(e => e.kind === 'crisis_resolved')!;
  };

  it('says "it worked" only for a roll that was won', () => {
    const sure = answer({});
    expect(sure).toMatchObject({ data: { rolled: false } });
    expect(`${sure.title} ${sure.text}`).not.toMatch(/worked|backfired/);
    expect(sure.title).toBe('Oil on the water: Send a tug');
    expect(answer({ successChance: 100 })).toMatchObject({ data: { rolled: false } });
    expect(answer({ successChance: 0, failureConsequences: { economicChange: -20 } }))
      .toMatchObject({ title: 'Send a tug: it backfired', data: { rolled: true, success: false } });
    const won = answer({ successChance: 99.99 });
    expect(won).toMatchObject({ title: 'Send a tug: it worked', data: { rolled: true, success: true } });
  });
});

describe('goals (ISS-161)', () => {
  it.each(MAJOR_POWERS)('nothing is under way on turn 1 for %s', faction => {
    const s = createSession(faction, 2);
    goalProgress(s).forEach(g => expect(g.progress, g.type).toBeLessThanOrEqual(3));
    expect(leadingGoal(goalProgress(s)).type).toBe('points');
  });

  it('says why a goal cannot be counted or what holds it back', () => {
    const s = createSession('usa', 2);
    const goal = (type: string) => goalProgress(s).find(g => g.type === type)!;
    expect(goal('nobel_peace')).toMatchObject({ progress: 0, note: `Counts from turn ${RULES.end.fromTurn}`, waiting: true });
    MAJOR_POWERS.filter(f => f !== 'usa').forEach(f => {
      Object.assign(getTensionBetween(s.game, 'usa', f)!, { tensionLevel: 'cooperation', tensionValue: 5 });
    });
    expect(goal('nobel_peace').progress).toBe(0);
    expect(leadingGoal(goalProgress(s)).type).not.toBe('nobel_peace');
    s.game.turn = RULES.end.fromTurn;
    expect(goal('military').note).toMatch(/^Russia's forces are 1\.8 times yours$/);
    expect(goal('nobel_peace')).toMatchObject({ met: true });
    expect(goal('nobel_peace').progress).toBeGreaterThan(50);
  });

  it('never looks close while a rival is far ahead', () => {
    const s = createSession('usa', 2);
    s.game.turn = 19;
    s.game.factions.russia.victoryPoints = 400;
    s.game.factions.usa.victoryPoints = 150;
    trackOf(s.game).income = { usa: 80, russia: 300 };
    trackOf(s.game).firstIncome = { usa: 60, russia: 90 };
    const goals = goalProgress(s);
    expect(goals.find(g => g.type === 'points')).toMatchObject({ progress: 0, note: 'Russia leads by 250' });
    expect(goals.find(g => g.type === 'economic')!.progress).toBeLessThan(10);
  });
});

describe('income forecast', () => {
  it('equals the income of a turn in which nobody interferes, over seeded matches', () => {
    let compared = 0;
    for (let seed = 1; seed <= 40; seed++) {
      playMatch(MAJOR_POWERS[seed % 4], seed, seed % 2 ? 'competent' : 'passive', {
        untilTurn: 16,
        onTurn: session => {
          const quiet = structuredClone(session) as GameSession;
          const { game } = quiet;
          if (game.nuclearPrompt || game.activeCrisis) return;
          (Object.keys(game.factions) as FactionId[]).forEach(f => { game.actionPoints = { ...game.actionPoints, [f]: 0 }; });
          game.attackPlans = [];
          const before = JSON.stringify(quiet);
          const forecast = incomeForecast(quiet);
          expect(JSON.stringify(quiet)).toBe(before);
          const { events } = runCommand(quiet, { type: 'end_turn' });
          const disturbed = events.some(e => e.turn === game.turn && (
            (e.kind === 'world' && e.data.eventId !== 'nuclear_cost') || e.kind === 'discovery'
            || (e.kind === 'environment' && e.importance > 1)
            // A vote that was on its way needs no order any more, and takes the income of the zone along.
            || (e.kind === 'capture' && (e.actor === game.playerFaction || e.data.previousOwner === game.playerFaction))
            // A prize or a refund can fill the treasury before the income arrives.
            || (e.kind === 'flashpoint' && e.data.status === 'settled' && e.data.winner === game.playerFaction)
            || (e.kind === 'project' && e.data.status === 'lost' && e.scope === 'you')));
          if (disturbed) return;
          const income = events.find(e => e.kind === 'income' && e.title.startsWith('Income:'))!;
          expect(forecast, `seed ${seed} turn ${game.turn}`).toEqual(income.kind === 'income' && income.data.delta);
          compared++;
        },
      });
    }
    // The calendar now brings an event of its own on five turns, and those are never quiet.
    expect(compared).toBeGreaterThan(25);
  }, 400_000);
});

describe('world events (ISS-170)', () => {
  it('has at least 28, and none returns within 8 turns', () => {
    expect(RANDOM_EVENTS.length).toBeGreaterThanOrEqual(28);
    const seen = new Set<string>();
    let events = 0;
    let turns = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const run = playMatch(MAJOR_POWERS[seed % 4], seed, 'passive');
      const last = new Map<string, number>();
      turns += run.session.game.turn;
      run.events.forEach(e => {
        if (e.kind !== 'world') return;
        const { eventId } = e.data;
        // What the calendar holds counts for how full a turn is, but follows its own rhythm.
        if (SCRIPTED_EVENTS[e.turn]?.id === eventId) events++;
        if (!RANDOM_EVENTS.some(x => x.id === eventId)) return;
        seen.add(eventId);
        events++;
        expect(e.text).not.toMatch(/undefined|NaN/);
        if (last.has(eventId)) expect(e.turn - last.get(eventId)!).toBeGreaterThan(RULES.events.worldCooldownTurns);
        last.set(eventId, e.turn);
      });
    }
    expect(seen.size).toBeGreaterThan(26);
    // Round 1 had 0.83 a turn.
    expect(events / turns).toBeGreaterThan(0.7);
    expect(events / turns).toBeLessThan(1);
  }, 120_000);
});

describe('old saves and icons', () => {
  it('a round 1 session without the new fields plays to the end', () => {
    for (const faction of MAJOR_POWERS) {
      const { session } = playMatch(faction, 21, 'competent', { untilTurn: 7 });
      const old = JSON.parse(JSON.stringify(session)) as GameSession;
      delete old.game.attackPlans;
      delete old.game.opportunities;
      delete old.game.opportunitiesUsed;
      delete old.game.track!.firstIncome;
      old.game.log = old.game.log!.filter(e => e.kind !== 'threat' && e.kind !== 'opportunity');
      goalProgress(old).forEach(g => expect(Number.isFinite(g.progress)).toBe(true));
      incomeForecast(old);
      const run = playMatch(faction, 21, 'competent', { from: old });
      expect(run.session.game.outcome).toBeTruthy();
      expect(run.problems).toEqual([]);
    }
  }, 60_000);

  it('achievements name an icon and use no emoji (ISS-150)', () => {
    Object.values(ACHIEVEMENTS).forEach(a => expect(a.icon).toMatch(/^[a-zA-Z]+$/));
  });
});
