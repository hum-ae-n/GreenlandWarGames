// Why the points moved, what comes next, and when a match stands still or is lost (ISS-391, ISS-392).
import { describe, expect, it, vi } from 'vitest';
import { forwardHook } from '../../src/features/briefing/hook';
import { lastTwo } from '../../src/features/briefing/summary';
import { causesOf, reasonsFor, stallOf } from '../../src/features/briefing/why';
import { wordsIn } from '../../src/features/feedback/punch';
import { outOfReach } from '../../src/features/goals/reach';
import { lastNightOf } from '../../src/features/goals/tonight';
import { runCommand } from '../../src/game/commands';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import { regretOf, unspentOrders } from '../../src/game/unspent';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 600_000 });

describe('why the points moved', () => {
  it('is told in three short lines at most, and names the larger part of every big change', () => {
    let big = 0;
    let missed = 0;
    for (const faction of MAJOR_POWERS) for (const [seed, bot] of [[1, 'passive'], [2, 'claimer'], [3, 'competent'], [4, 'competent']] as const) playMatch(faction, seed, bot, { onTurn: session => {
      const { game } = session;
      if (game.turn < 2 || game.outcome) return;
      const causes = causesOf(session);
      expect(causes.length).toBeLessThanOrEqual(3);
      causes.forEach(({ text }) => {
        expect(text).not.toMatch(/undefined|NaN|null|(up|down) 0\b/);
        expect(wordsIn(text), text).toBeLessThanOrEqual(12);
      });
      const { now, before } = lastTwo(game);
      const lost = Object.keys(now.owners).filter(id => before!.owners[id] === faction && now.owners[id] !== faction);
      // A lost zone comes first, and is named or counted.
      if (lost.length > 0) expect(causes[0]).toMatchObject({ id: 'lost' });
      if (lost.length === 1) expect(causes[0].text).toContain(game.zones[lost[0]].name);
      const change = now.points[faction] - before!.points[faction];
      // The rows about the player add up to the change that stands above them, to the point.
      const shown = Math.round(now.points[faction]) - Math.round(before!.points[faction]);
      expect(causes.filter(c => !c.rival).reduce((sum, c) => sum + c.points, 0)).toBe(shown);
      if (shown !== 0) expect(causes.some(c => !c.rival)).toBe(true);
      causes.filter(c => !c.rival).forEach(c => {
        expect(c.points).not.toBe(0);
        // The words pull the same way as the number.
        if (/ up \d/.test(c.text) && c.id !== 'rest') expect(c.points, c.text).toBeGreaterThan(0);
        if (/ down \d/.test(c.text) && c.id !== 'rest') expect(c.points, c.text).toBeLessThan(0);
      });
      if (Math.abs(change) < 10) return;
      big++;
      const own = causes.filter(c => !c.rival).reduce((sum, c) => sum + c.points, 0);
      if (Math.sign(own) !== Math.sign(change) || Math.abs(own - change) > 15) missed++;
    } });
    expect(big).toBeGreaterThan(60);
    expect(missed / big).toBeLessThan(0.08);
  });

  it('has an honest line for a single point (China, turn 7)', () => {
    const session = still(0, 7);
    const { game } = session;
    const [before, now] = game.turnHistory!.slice(-2);
    now.points = { ...before.points, eu: before.points.eu + 1 };
    expect(causesOf(session).filter(c => !c.rival)).toEqual([{ id: 'rest', points: 1, text: 'Small change. Nobody has claimed it' }]);
    now.points = { ...before.points };
    expect(causesOf(session)).toEqual([]);
  });

  it('names a claim, and the influence it cost', () => {
    const start = createSession('usa', 4);
    const claimed = runCommand(start, { type: 'zone_action', actionId: 'claim', zoneId: 'high_arctic_west' });
    expect(claimed.ok, claimed.reason).toBe(true);
    const { session } = runCommand(claimed.session, { type: 'end_turn' });
    expect(causesOf(session)[0]).toMatchObject({ id: 'won', text: 'You claimed High Arctic West' });
  });

  it('says nothing about a save whose turn before is not on record', () => {
    const { session } = playMatch('usa', 4, 'passive', { untilTurn: 5 });
    const old = structuredClone(session);
    old.game.turnHistory = old.game.turnHistory!.slice(-1);
    expect(causesOf(old)).toEqual([]);
    // One from before the parts were kept still has its zones and its influence.
    const older = structuredClone(session);
    older.game.turnHistory!.forEach(record => { delete record.parts; });
    expect(() => causesOf(older)).not.toThrow();
  });

  it('counts the treaty of an ally chosen before the match as old', () => {
    const { session } = runCommand(createSession('usa', 4, { ally: 'eu' }), { type: 'end_turn' });
    expect(causesOf(session).map(c => c.id)).not.toContain('treaties');
  });
});

/** Five turns and more on which this many points were made in all. */
const still = (made: number, turn = 12): GameSession => {
  const session = createSession('eu', 5);
  const { game } = session;
  Object.assign(game, { turn, activeCrisis: null, opportunities: [], flashpoints: [], campaigns: [], attackPlans: [] });
  const owners = Object.fromEntries(Object.values(game.zones).map(z => [z.id, z.controller]));
  game.turnHistory = Array.from({ length: turn - 1 }, (_, i) => ({
    turn: i + 1, owners, points: { ...Object.fromEntries(Object.keys(game.factions).map(f => [f, 200 + i * 20])), eu: 200 + (made * i) / 5 } as never,
    player: { influencePoints: 50, economicOutput: 50, icebreakerCapacity: 1, militaryReadiness: 50, legitimacy: 60 }, ice: 70, notable: [],
  }));
  return session;
};

describe('a match that stands still (ISS-391)', () => {
  it('is said with a way out, on the first turn of it and every third', () => {
    // The first turn on which there are five to look back on is the seventh.
    expect([7, 8, 9, 10].map(turn => stallOf(still(4, turn)) !== null)).toEqual([true, false, false, true]);
    const session = still(4, 13);
    expect(stallOf(session)).toMatchObject({ made: 4, rivalMade: 100 });
    const hook = forwardHook(session);
    expect(hook).toMatchObject({ kind: 'stall', title: 'You are standing still: +4 points in 5 turns' });
    expect(hook.act).toBeTruthy();
  });

  it('is called losing ground when it goes down', () => {
    expect(forwardHook(still(-60, 13)).title).toBe('You are losing ground: -60 points in 5 turns');
  });

  it('is not said to somebody who moves', () => {
    expect(stallOf(still(40, 13))).toBeNull();
  });

  it('is among the reasons when something more urgent has the last line', () => {
    const session = still(4, 13);
    expect(reasonsFor(session, 'attack').map(c => c.id)).toContain('stall');
    expect(reasonsFor(session, 'stall').map(c => c.id)).not.toContain('stall');
  });
});

describe('an early win of somebody else', () => {
  it('is explained where it is named', () => {
    let named = 0;
    for (const seed of [5, 6, 7, 8, 9]) playMatch('usa', seed, 'claimer', { untilTurn: 14, onTurn: session => {
      const hook = forwardHook(session);
      if (hook.kind !== 'goal' || !/could win early/.test(hook.title)) return;
      named++;
      expect(hook.title).toMatch(/^\w+ could win early: \d+ of \d+ (zones|treaties)$/);
      expect(hook.act).toMatch(/^\d+ (zones|treaties) held for \d+ turns win/);
      if (session.game.turn < RULES.end.fromTurn) expect(hook.act).toContain(`from turn ${RULES.end.fromTurn}`);
    } });
    expect(named).toBeGreaterThan(0);
  });
});

describe('the last night when it is lost (ISS-392)', () => {
  const behind = (gap: number, turn = 20): GameSession => {
    const session = createSession('usa', 5);
    Object.assign(session.game, { turn, activeCrisis: null, opportunities: [], flashpoints: [], campaigns: [], attackPlans: [] });
    MAJOR_POWERS.forEach((f, i) => { session.game.factions[f].victoryPoints = f === 'usa' ? 100 : 100 + gap + i * 10; });
    return session;
  };

  it('says so, and what is left to play for', () => {
    const night = lastNightOf(behind(600))!;
    expect(night.line).toMatch(/First is out of reach: EU 630 ahead\.$/);
    expect(night.left).toMatch(/^Play for third/);
    expect(forwardHook(behind(600)).title).toMatch(/^The last turn\. First is gone/);
  });

  it('names the leader and not only the neighbour while it can still be won', () => {
    expect(outOfReach(behind(5).game)).toBeNull();
    expect(lastNightOf(behind(5))!.line).toMatch(/EU leads by 35, Russia 15 ahead\.$/);
  });

  it('is never said to somebody who then wins, nor before the last two evenings', () => {
    expect(outOfReach(behind(600, 18).game)).toBeNull();
    for (const faction of MAJOR_POWERS) for (let seed = 1; seed <= 10; seed++) {
      let gone = false;
      const { session } = playMatch(faction, seed, 'competent', { onTurn: ({ game }) => { gone ||= outOfReach(game) !== null; } });
      if (session.game.outcome?.winner === faction) expect(gone, `${faction} ${seed}`).toBe(false);
    }
  });
});

describe('what is worth asking about before the turn ends', () => {
  it('is a zone that can be claimed and paid for, and nothing once it cannot', () => {
    const session = createSession('usa', 4);
    const regret = regretOf(session.game)!;
    expect(regret.kind).toBe('claim');
    expect(runCommand(session, { type: 'zone_action', actionId: 'claim', zoneId: regret.zoneId! }).ok).toBe(true);
    const poor = structuredClone(session);
    Object.assign(poor.game.factions.usa.resources, { influencePoints: 0, economicOutput: 0 });
    expect(regretOf(poor.game)).toBeNull();
  });

  it('is nothing without actions, and never a campaign that takes more than tonight', () => {
    for (const faction of MAJOR_POWERS) playMatch(faction, 3, 'claimer', { onTurn: ({ game }) => {
      expect(regretOf(game)?.kind).not.toBe('campaign');
      unspentOrders(game).forEach(({ text, order }) => expect(`${text} ${order}`).not.toMatch(/undefined|null/));
    } });
  });
});
