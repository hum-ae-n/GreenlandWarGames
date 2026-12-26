import { afterAll, describe, expect, it, vi } from 'vitest';
import { ambitionSteps } from '../../src/game/ambitions';
import { runCommand } from '../../src/game/commands';
import { counterOf } from '../../src/game/countermoves';
import { finishLinesOf } from '../../src/game/finishLine';
import { firstGoals, trayGoals } from '../../src/game/goals';
import { givesAtOnce, kindOf, nextStepOf } from '../../src/game/nextStep';
import type { NextStep } from '../../src/game/nextStep';
import { AMBITIONS, RULES, apOf, needOf } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { newTreaties } from '../../src/game/state';
import { signTreaty } from '../../src/game/treaties';
import { MAJOR_POWERS } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { progressOf, whenOf } from '../../src/features/goals/firstSeen';
import { REMARKS, poolOf, verbOf } from '../../src/features/goals/stepWords';
import { playMatch } from '../engine/bots';
import { anyOrder, openingOf, playOut, pointsOf, settle, theLine, won } from './followers';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 900_000 });

const breathe = () => new Promise(resolve => setTimeout(resolve));

/** Two at most, of different kinds, legal as they stand, each with its price and what it brings. */
const checkIdeas = (session: GameSession, step: NextStep, where: string): void => {
  const ideas = step.ideas!;
  expect(ideas.length, where).toBeLessThanOrEqual(2);
  expect(new Set(ideas.map(o => kindOf(o.command!))).size, where).toBe(ideas.length);
  ideas.forEach(idea => {
    const { ok, reason, session: after } = runCommand(session, idea.command!);
    expect(ok && idea.ok, `${where}, ${idea.label}: ${reason}`).toBe(true);
    expect(idea.price && idea.gain, `${where}, ${idea.label}`).toBeTruthy();
    if (givesAtOnce(idea)) expect(after.game.rng?.cursor, `${where}, ${idea.label} rolled dice`).toBe(session.game.rng?.cursor);
  });
};

/** Everything the line says has to be so. Returns the kind of order, or what it waits for. */
const check = (session: GameSession, step: NextStep): string => {
  const { game } = session;
  const where = `${game.playerFaction} ${game.rng?.seed}, turn ${game.turn}: ${step.title}`;
  const rows = [...(step.order ? [step.order] : []), ...(step.ideas ?? [])];
  const said = `${step.name} ${step.title} ${progressOf(step)} ${step.pays ?? ''} ${step.note ?? ''} ${rows.map(o => `${o.label} ${o.gain} ${o.price ?? ''} ${o.reason ?? ''}`).join(' ')} ${REMARKS[poolOf(step)][0]}`;
  expect(said, where).not.toMatch(/undefined|NaN|null|Infinity|\+-|\+0 |keeps 1 of|the the /);
  expect(step.zones.length, where).toBeLessThanOrEqual(3);
  expect(new Set(step.zones).size).toBe(step.zones.length);
  step.zones.forEach(id => expect(game.zones[id], where).toBeDefined());
  if (step.state === 'given' || step.state === 'safe') {
    expect(step.order, where).toBeNull();
    expect(step.zones, where).toEqual([]);
    expect(step.note, where).toMatch(/^[A-Z].{20,}\.$/);
    checkIdeas(session, step, where);
    return step.state;
  }
  expect(step.note ?? step.ideas, where).toBeUndefined();
  const order = step.order!;
  expect(order, where).not.toBeNull();
  if (step.state === 'answer') {
    const counter = counterOf(game)!;
    expect(order.command, where).toMatchObject({ type: 'take_opportunity', opportunityId: counter.offerId });
    expect(order.label, where).toMatch(/^Answer .+ about .+/);
    expect(order.gain, where).toBe(`or ${counter.threat}`);
    expect(givesAtOnce(order), where).toBe(false);
    expect(runCommand(session, order.command!).ok, where).toBe(order.ok);
    if (!order.ok) expect(order.reason, where).toMatch(/.{12,}[.!]$/);
    return 'answer';
  }
  expect(order.zoneId ?? step.zones[0], where).toBe(step.zones[0]);
  if (!order.ok) {
    expect(order.reason, where).toMatch(/.{12,}[.!]$/);
    expect(givesAtOnce(order)).toBe(false);
    return `waits: ${whenOf(order).replace(/\d+/, 'n')}`;
  }
  expect(order.reason).toBeUndefined();
  const { ok, reason, session: after } = runCommand(session, order.command!);
  expect(ok, `${where}, ${order.label}: ${reason}`).toBe(true);
  // One press gives it, so nothing about it may be a surprise.
  if (givesAtOnce(order)) expect(after.game.rng?.cursor, `${where}, ${order.label} rolled dice`).toBe(game.rng?.cursor);
  expect(apOf(game, game.playerFaction) - apOf(after.game, game.playerFaction), order.label).toBe(Number(/^(\d+) AP/.exec(order.price!)?.[1] ?? 0));
  return kindOf(order.command!);
};

describe('the next step', () => {
  it('is an order that can be given, or says what is missing, in 40 matches of all four powers', async () => {
    const kinds = new Set<string>();
    const goals = new Set<string>();
    const states = new Set<string>();
    let looks = 0;
    let blank = 0;
    for (const [n, faction] of MAJOR_POWERS.entries()) for (let i = 0; i < 10; i++) {
      await breathe();
      const from = openingOf(faction, 500 + n * 10 + i, i % 3);
      if (!from) continue;
      playOut(from, i % 2 ? theLine : anyOrder, i, session => {
        const { game } = session;
        if (apOf(game, game.playerFaction) === 0) return;
        const before = structuredClone(session);
        const step = nextStepOf(session);
        if (!step) {
          expect(finishLinesOf(session).length, `${faction}, turn ${game.turn}`).toBeGreaterThan(0);
          return;
        }
        looks++;
        const kind = check(session, step);
        if (step.order && !step.order.ok) blank++;
        states.add(step.state);
        kinds.add(kind);
        goals.add(step.goal);
        expect(session, `${faction}, turn ${game.turn}`).toEqual(before);
        expect(nextStepOf(session)).toBe(step);
      });
    }
    expect(looks).toBeGreaterThan(700);
    expect([...states].sort()).toEqual(['answer', 'given', 'order', 'safe']);
    // With an action left there is usually something to do with it.
    expect(blank / looks).toBeLessThan(0.3);
    ['campaign', 'answer_campaign', 'invest', 'propose_treaty', 'build_unit', 'start_research'].forEach(kind => expect([...kinds]).toContain(kind));
    expect(goals.size).toBeGreaterThanOrEqual(5);
  });

  it('is silent before the second act and after the match', () => {
    playMatch('china', 12, 'claimer', { untilTurn: AMBITIONS.fromTurn, onTurn: session => expect(nextStepOf(session)).toBeNull() });
    const over = playMatch('china', 12, 'passive').session;
    expect(over.game.outcome).toBeTruthy();
    expect(nextStepOf(over)).toBeNull();
  });

  it('gives way to a countdown', () => {
    const session = structuredClone(openingOf('usa', 7)!);
    const { game } = session;
    game.turn = 14;
    Object.values(game.zones).filter(z => z.controller !== 'usa').forEach(z => { z.controller = 'eu'; });
    game.track!.streaks = { eu: { hegemonic: 1 } };
    expect(finishLinesOf(session).length).toBeGreaterThan(0);
    expect(nextStepOf(session)).toBeNull();
  });

  it('names the declared goal, its first open step, and what the step pays', () => {
    for (const nth of [0, 1, 2]) {
      const session = openingOf('russia', 31, nth)!;
      const step = nextStepOf(session)!;
      const said = session.game.ambitions!.russia!;
      const [first] = ambitionSteps(session, 'russia');
      expect(step).toMatchObject({ goal: said.id, declared: true, title: first.text, have: first.have, need: first.need, pays: first.pays, at: { step: 1, of: 3 } });
    }
  });

  it('goes for the goal behind the question while nothing is declared', () => {
    const session = playMatch('eu', 9, 'competent', { untilTurn: 7 }).session;
    delete session.game.ambitions;
    const open = structuredClone(session);
    expect(trayGoals(open)[2].title).toBe('Choose what you want to win by');
    const step = nextStepOf(open)!;
    expect(step.declared).toBe(false);
    expect(step.at).toBeUndefined();
    expect(step.title).not.toMatch(/^Choose/);
    check(open, step);
  });

  it('says when the money will be there, with both numbers', () => {
    const session = structuredClone(openingOf('russia', 31, 0)!);
    const { resources } = session.game.factions.russia;
    session.game.ambitions = { russia: { id: 'diplomatic', declaredTurn: 7, stepsDone: 0 } };
    Object.assign(resources, { influencePoints: 4.7, economicOutput: 0, legitimacy: 80 });
    session.game.actionPoints = { russia: 3 };
    const { order } = nextStepOf(session)!;
    expect(order!.ok).toBe(false);
    expect(order!.reason).toMatch(/^(Next turn|On turn \d+): \d+ influence are needed and you have 4\.$/);
    expect(verbOf(order!)).toBe('Why?');
    session.game.actionPoints = { russia: 0 };
    resources.influencePoints = 150;
    expect(nextStepOf({ ...session })!.order!.reason).toBe('Next turn: every action of this turn is spent.');
    expect(nextStepOf({ ...session, game: { ...session.game, turn: RULES.maxTurns } })?.order?.reason ?? 'no next turn').toMatch(/no next turn/);
  });

  it('carries one order a turn, given through the line or by hand, over a reload and back by undo', () => {
    let given = 0;
    for (const [n, faction] of MAJOR_POWERS.entries()) for (const nth of [0, 1, 2]) {
      const session = openingOf(faction, 40 + n, nth)!;
      const step = nextStepOf(session);
      if (!step || step.state !== 'order' || !step.order!.ok || !step.order!.command || kindOf(step.order!.command) === 'extract') continue;
      const { session: after } = runCommand(session, step.order!.command);
      const now = nextStepOf(after);
      if (!now) continue;
      const where = `${faction}, ${step.goal}, ${step.order!.label}`;
      // Talks may only have opened the door to a signature.
      if (step.goal === 'diplomatic' && now.state === 'order' && kindOf(step.order!.command) !== 'propose_treaty') continue;
      given++;
      expect(['given', 'safe'], where).toContain(now.state);
      expect(nextStepOf(JSON.parse(JSON.stringify(after)) as GameSession), where).toEqual(now);
      expect(nextStepOf(session), where).toBe(step);
      const tomorrow = settle(runCommand(settle(after), { type: 'end_turn' }).session);
      const next = nextStepOf(tomorrow);
      if (next) expect(next.state, where).not.toBe('given');
    }
    expect(given).toBeGreaterThanOrEqual(6);
  });

  it('is safe when the goal is met, and says what would undo it', () => {
    const session = structuredClone(openingOf('russia', 31, 0)!);
    const { game } = session;
    game.turn = 9;
    game.ambitions = { russia: { id: 'military', declaredTurn: 7, stepsDone: 0 } };
    game.militaryUnits.filter(u => u.owner !== 'russia').forEach(u => { u.strength = 20; });
    const step = nextStepOf(session)!;
    expect(step).toMatchObject({ state: 'safe', order: null, zones: [] });
    expect(step.note).toMatch(/is at \d+% of your forces: \d+% would undo your lead, and \d+ new units? would do it\.$/);
    expect(step.ideas!.some(o => o.command!.type === 'build_unit')).toBe(false);
  });

  it('still asks for a treaty that is about to run out, and for nothing on top', () => {
    const session = structuredClone(openingOf('eu', 9, 0)!);
    const { game } = session;
    game.turn = 9;
    game.ambitions = { eu: { id: 'diplomatic', declaredTurn: 7, stepsDone: 0 } };
    game.log = [];
    Object.assign(game.factions.eu.resources, { influencePoints: 100, legitimacy: 90 });
    game.relations.filter(r => r.factions.includes('eu')).forEach(r => { r.tensionLevel = 'cooperation'; r.treaties = []; });
    game.treatyTerms = [];
    (['norway', 'canada', 'nato', 'usa', 'denmark'] as const).forEach(f => signTreaty(game, 'eu', f, 'Arctic Security Pact'));
    (['norway', 'canada', 'nato', 'usa', 'denmark'] as const).forEach(f => signTreaty(game, 'eu', f, 'Arctic Cooperation Treaty'));
    const held = newTreaties(game, 'eu');
    const need = needOf(game, 'eu').diplomaticTreaties;
    expect(held).toBeGreaterThan(need);
    const calm = nextStepOf(session)!;
    expect(calm.state).toBe('safe');
    expect(calm.note).toContain(`${held} new treaties`);
    expect(calm.ideas!.some(o => o.command!.type === 'policy' && o.command!.actionId === 'propose_treaty')).toBe(false);
    game.treatyTerms!.slice(0, held - need + 1).forEach(t => { t.endsTurn = game.turn; });
    const step = nextStepOf({ ...session })!;
    expect(step.state).toBe('order');
    expect(step.order!.command!.type).toBe('renew_treaty');
    expect(step.order!.gain).toBe(`or you hold ${held - 1} new treaties, not ${held}`);
  });

  it('has three remarks for an evening without an order, and more than one for the rest', () => {
    const step = (ok: boolean): NextStep => ({
      goal: 'points', declared: false, name: '', title: '', have: 0, need: 1, zones: [], state: 'order',
      order: { label: '', gain: '', ok, ...(ok ? { command: { type: 'campaign', zoneId: 'svalbard' } } : { reason: 'No.' }) },
    });
    expect(poolOf(step(false))).toBe('waiting');
    expect(poolOf(step(true))).toBe('campaign');
    Object.values(REMARKS).forEach(lines => {
      expect(new Set(lines).size).toBe(lines.length);
      expect(lines.length).toBeGreaterThanOrEqual(3);
      // They stand in a narrow column.
      lines.forEach(line => expect(line.length, line).toBeLessThan(62));
    });
  });
});

describe('whoever follows the line', () => {
  const tally = { matches: 0, line: 0, any: 0, points: [0, 0] };
  afterAll(() => console.log(`The line against any legal order, ${tally.matches} matches: ${tally.line} and ${tally.any} won, ${
    tally.points.map(sum => Math.round(sum / tally.matches)).join(' and ')} points on average`));

  it('wins more often than whoever gives any legal order, and has more points', async () => {
    for (const [n, faction] of (MAJOR_POWERS as readonly FactionId[]).entries()) for (let i = 0; i < 10; i++) {
      await breathe();
      const from = openingOf(faction, 300 + n * 10 + i, i % 3);
      if (!from) continue;
      const line = playOut(from, theLine, i);
      const any = playOut(from, anyOrder, i);
      tally.matches++;
      tally.line += Number(won(line));
      tally.any += Number(won(any));
      tally.points[0] += pointsOf(line);
      tally.points[1] += pointsOf(any);
    }
    expect(tally.matches).toBeGreaterThanOrEqual(36);
    expect(tally.line).toBeGreaterThan(tally.any);
    expect(tally.points[0]).toBeGreaterThan(tally.points[1]);
  });
});

describe('goals for a match that begins later', () => {
  it('are picked once, stay, and change nothing else', () => {
    const session = createSession('china', 77);
    session.game.turn = 9;
    session.game.season = 'summer';
    const before = structuredClone(session);
    firstGoals(session);
    const { trayGoals: goals, spareGoals, ...rest } = session.game;
    expect({ ...session, game: rest }).toEqual(before);
    expect(goals?.map(g => g.span)).toEqual(['turn', 'soon']);
    expect(goals?.every(g => g.fromTurn === 9)).toBe(true);
    expect(spareGoals).toBeDefined();
    expect(trayGoals(session).slice(0, 2).map(g => g.id)).toEqual(trayGoals(structuredClone(session)).slice(0, 2).map(g => g.id));
  });
});
