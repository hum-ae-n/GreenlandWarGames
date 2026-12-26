import { describe, expect, it, vi } from 'vitest';
import { SCENARIOS as LIGHT, scenarioLength, scenarioMatch, turnsIn } from '../../src/data/scenarios';
import { STAR_REMARKS } from '../../src/features/scenario/remarks';
import { captionsOf, tell } from '../../src/features/ending/epilogue';
import { buildRecord } from '../../src/features/recap/build';
import { isRecord } from '../../src/features/recap/record';
import { startYearOf } from '../../src/game/calendar';
import { SCENARIOS, scenarioOrders, scenarioStars } from '../../src/game/scenarios';
import type { ScenarioInfo, ScenarioOrder } from '../../src/game/scenarios';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { RULES } from '../../src/game/rules';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playDutiful, playScenario, startOf } from './bots';

vi.setConfig({ testTimeout: 180_000 });

/** SEEDS=40 for the numbers of the report. */
const SEEDS = Array.from({ length: Number(process.env.SEEDS ?? 40) }, (_, i) => i + 1);
const byId = (id: string): ScenarioInfo => SCENARIOS.find(s => s.id === id)!;
const words = (text: string): number => text.split(/\s+/).length;
const mean = (list: number[]): number => list.reduce((sum, n) => sum + n, 0) / list.length;

describe('the four scenarios', () => {
  it('are one for each great power, short, and explained in few words', () => {
    expect(SCENARIOS).toBe(LIGHT);
    expect(SCENARIOS.map(s => s.faction).sort()).toEqual([...MAJOR_POWERS].sort());
    for (const info of SCENARIOS) {
      expect(turnsIn(info)).toBe(RULES.maxTurns - info.startTurn + 1);
      expect(turnsIn(info)).toBeGreaterThanOrEqual(6);
      expect(turnsIn(info)).toBeLessThanOrEqual(10);
      expect(words(info.brief), info.name).toBeLessThanOrEqual(60);
      expect(info.orders).toHaveLength(3);
      expect(new Set(STAR_REMARKS[info.id]).size).toBe(4);
      expect(scenarioLength(info)).toContain(`${info.startYear}`);
    }
  });

  it.each(SCENARIOS)('$name begins with a whole and sane match', info => {
    const session = startOf(info, 7);
    const { game, tech } = session;
    expect(JSON.parse(JSON.stringify(session))).toEqual(session);
    expect(startOf(info, 7)).toEqual(session);
    expect(game).toMatchObject({ scenario: info.id, turn: info.startTurn, year: info.startYear, playerFaction: info.faction, phase: 'planning', difficulty: info.difficulty });
    expect(game.season).toBe(info.startTurn % 2 ? 'summer' : 'winter');
    expect(startYearOf(game)).toBe(info.startYear - Math.floor((info.startTurn - 1) / 2));
    for (const [id, { controlledZones }] of Object.entries(game.factions))
      expect([...controlledZones].sort()).toEqual(Object.values(game.zones).filter(z => z.controller === id).map(z => z.id).sort());
    game.militaryUnits.forEach(u => expect(game.zones[u.location]).toBeTruthy());
    expect(game.techs).toEqual(tech.researched);
    expect(game.trayGoals).toHaveLength(2);
    expect(game.eventQueue).toEqual([]);
    expect(game.turnHistory?.map(t => t.turn)).toEqual([info.startTurn - 1]);
    expect(MAJOR_POWERS.filter(f => f !== info.faction).every(f => game.rivalMinds?.[f]?.intent)).toBe(true);
    const orders = scenarioOrders(session);
    expect(orders.map(o => o.text)).toEqual(info.orders);
    expect(orders.every(o => o.state === 'open')).toBe(true);
    // The number in the sentence is the one that is judged.
    orders.filter(o => o.need > 2).forEach(o => expect(o.text).toContain(` ${o.need} `));
    expect(scenarioStars(session)).toBe(0);
  });

  it('leave every other match as it was', () => {
    const usual = createSession('usa', 5, { difficulty: 'diplomat' });
    expect(usual.game).not.toHaveProperty('scenario');
    expect(usual.game).not.toHaveProperty('trayGoals');
    expect(scenarioOrders(usual)).toEqual([]);
    expect(scenarioStars(usual)).toBe(0);
    // An unknown one, or one for somebody else, changes nothing either.
    const same = JSON.stringify(usual);
    expect(JSON.stringify(createSession('usa', 5, { difficulty: 'diplomat', scenario: undefined }))).toBe(same);
    expect(JSON.stringify(createSession('usa', 5, { difficulty: 'diplomat', scenario: 'gone' }))).toBe(same);
    expect(JSON.stringify(createSession('usa', 5, { difficulty: 'diplomat', scenario: 'winter_convoy' }))).toBe(same);
  });

  it('start with what the title hands over', () => {
    const { faction, guided, ...options } = scenarioMatch(byId('winter_convoy'));
    expect(guided).toBe(false);
    expect(createSession(faction, 3, options)).toEqual(startOf(byId('winter_convoy'), 3));
  });
});

describe('played to the end', () => {
  it.each(SCENARIOS)('$name: a competent player gets one to two stars, a passive one hardly any, and three can be had', info => {
    const judge = (session: GameSession): ScenarioOrder[] => {
      expect(session.game.outcome).toBeTruthy();
      expect(session.game.turn).toBeLessThanOrEqual(RULES.maxTurns);
      const orders = scenarioOrders(session);
      expect(orders.every(o => o.state !== 'open')).toBe(true);
      expect(scenarioStars(session)).toBe(orders.filter(o => o.state === 'done').length);
      return orders;
    };
    const runs = (['passive', 'competent'] as const).map(bot => SEEDS.map(seed => {
      const run = playScenario(info, seed, bot);
      expect(run.problems, `${bot} ${seed}`).toEqual([]);
      return judge(run.session);
    }));
    const dutiful = SEEDS.slice(0, 16).map(seed => judge(playDutiful(info, seed)));
    const starsOf = (list: ScenarioOrder[][]): number[] => list.map(orders => orders.filter(o => o.state === 'done').length);
    const [passive, competent] = runs.map(starsOf);
    if (process.env.SEEDS) console.log(info.name, 'passive', mean(passive), 'competent', mean(competent), 'dutiful', mean(starsOf(dutiful)));
    // The numbers move a little with every change to the rules, so the edges are soft.
    expect(mean(passive)).toBeLessThan(1);
    expect(mean(competent)).toBeGreaterThan(0.7);
    expect(mean(competent)).toBeLessThan(2.2);
    expect(mean(starsOf(dutiful))).toBeGreaterThan(mean(competent) - 0.25);
    expect(starsOf(dutiful)).toContain(3);
    const all = [...runs.flat(), ...dutiful];
    [0, 1, 2].forEach(i => expect(new Set(all.map(orders => orders[i].state)), info.orders[i]).toEqual(new Set(['done', 'lost'])));
  });
});

describe('the record', () => {
  it.each(SCENARIOS)('of $name plays from the first turn there is', info => {
    const { session } = playScenario(info, 3, 'competent');
    const record = buildRecord(session, 1_800_000_000_000)!;
    expect(isRecord(JSON.parse(JSON.stringify(record)))).toBe(true);
    expect(record.startYear).toBe(startYearOf(session.game));
    expect(record.turns.map(t => t.turn).filter(t => t > 0)[0]).toBe(info.startTurn - 1);
    expect(record.turns.find(t => t.turn === info.startTurn - 1)!.notes).toEqual([info.before.title]);
    expect(JSON.stringify([tell(session), captionsOf(session)])).not.toMatch(/undefined|NaN/);
    expect(record.awards.length).toBeGreaterThan(0);
  });
});
