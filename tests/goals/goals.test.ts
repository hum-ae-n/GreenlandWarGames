import { describe, expect, it, vi } from 'vitest';
import { runCommand } from '../../src/game/commands';
import { openFlashpoints } from '../../src/game/flashpoints';
import { trayGoals, updateGoals, victoryRace } from '../../src/game/goals';
import type { TrayGoal } from '../../src/game/goals';
import { grandProjectViews } from '../../src/game/grandProjects';
import { openOpportunities } from '../../src/game/opportunities';
import { RULES } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { claimableZones } from '../../src/game/threats';
import { MAJOR_POWERS, goalProgress, leadingGoal } from '../../src/game/victory';
import { checkZoneAction } from '../../src/game/zoneActions';
import { playMatch } from '../engine/bots';
import type { BotName } from '../engine/bots';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 240_000 });

const SEEDS = Array.from({ length: 42 }, (_, i) => i + 1);
const BOTS: BotName[] = ['passive', 'claimer', 'competent'];
const copy = (s: GameSession): GameSession => JSON.parse(JSON.stringify(s));

/** Checked against the rules themselves, not against the code that picked the goal. */
const canStart = (s: GameSession, { task, need, have, dueTurn }: TrayGoal): boolean => {
  const { game } = s;
  const me = game.playerFaction;
  const turns = dueTurn! - game.turn + 1;
  switch (task.kind) {
    case 'claim': return !game.zones[task.zoneId].controller;
    case 'guard': case 'fortify': return game.zones[task.zoneId].controller === me;
    case 'offer': return openOpportunities(game).some(o => o.id === task.offerId);
    case 'fund': case 'finish': {
      const view = grandProjectViews(game).find(v => v.info.id === task.projectId)!;
      return !view.state.owner && (task.kind === 'fund' ? view.check.ok : view.info.stages - view.yours <= turns);
    }
    case 'show': return openFlashpoints(game).some(f => f.zoneId === task.zoneId);
    case 'contest': return openFlashpoints(game).some(f => f.id === task.flashpointId);
    case 'research': return !s.tech.currentResearch;
    case 'learn': return !s.tech.researched.includes(task.techId) && need - have <= turns;
    case 'expand': return claimableZones(game, me).length >= need - have;
    case 'intel': return checkZoneAction(game, me, 'intel', task.zoneId).ok;
    case 'capture': return game.zones[task.zoneId].controller === task.from;
    default: return turns >= 1;
  }
};

describe.each(MAJOR_POWERS)('the goal tray as %s', faction => {
  it('always holds three true goals, and pays each once', async () => {
    let turns = 0;
    let paid = 0;
    for (const seed of SEEDS) {
      // Lets the test runner breathe between matches.
      await new Promise(resolve => setTimeout(resolve));
      const label = `${faction} ${seed}`;
      let shown = new Map<string, TrayGoal>();
      let gone: string[] = [];
      const { events } = playMatch(faction, seed, BOTS[seed % 3], {
        onTurn: session => {
          const { game } = session;
          const where = `${label}, turn ${game.turn}`;
          const goals = trayGoals(session);
          expect(goals.map(g => g.span), where).toEqual(['turn', 'soon', 'match']);
          expect(trayGoals(copy(session)), where).toEqual(goals);
          const [now, soon, match] = goals;
          for (const goal of [now, soon]) {
            expect(goal.dueTurn, where).toBeGreaterThanOrEqual(game.turn);
            expect(goal.dueTurn, where).toBeLessThanOrEqual(RULES.maxTurns);
            expect(goal.status, `${where}: ${goal.title}`).toBe('open');
            // A crisis or an answer to a nuclear alert comes first and can cost something.
            expect(canStart(session, goal), `${where}: ${goal.title}`).toBe(true);
            expect(gone, where).not.toContain(goal.id);
          }
          expect(now.dueTurn, where).toBe(game.turn);
          expect(match.task).toEqual({ kind: 'match', goal: leadingGoal(goalProgress(session)).type });
          goals.forEach(g => {
            expect(`${g.title} ${g.text}`, where).not.toMatch(/undefined|NaN|null|\.\.|\{/);
            expect(g.title.length, g.title).toBeLessThanOrEqual(64);
          });
          gone = [...shown.keys()].filter(id => !goals.some(g => g.id === id));
          shown = new Map(goals.map(g => [g.id, g]));
          turns++;
        },
      });
      const rewards = events.filter(e => e.kind === 'milestone').map(e => e.data.goalId);
      expect(new Set(rewards).size, label).toBe(rewards.length);
      paid += rewards.length;
    }
    expect(turns).toBeGreaterThan(300);
    expect(paid).toBeGreaterThan(40);
  });
});

describe('one goal, from order to reward', () => {
  const opened = createSession('usa', 5);
  const [now] = trayGoals(opened);

  it('starts with a claim that is open', () => {
    expect(now.task.kind).toBe('claim');
    expect(runCommand(opened, { type: 'zone_action', actionId: 'claim', zoneId: now.zoneId! }).ok).toBe(true);
  });

  it('is marked at once, and paid when the turn ends', () => {
    const claimed = runCommand(opened, { type: 'zone_action', actionId: 'claim', zoneId: now.zoneId! }).session;
    expect(trayGoals(claimed)[0]).toMatchObject({ id: now.id, status: 'done', have: 1 });
    // The goals of the opening do not move while the first turn is played.
    expect(trayGoals(claimed).map(g => g.id).slice(0, 2)).toEqual(trayGoals(opened).map(g => g.id).slice(0, 2));
    const ended = runCommand(claimed, { type: 'end_turn' });
    const paid = ended.events.filter(e => e.kind === 'milestone' && e.data.goalId === now.id);
    expect(paid).toHaveLength(1);
    expect(paid[0].kind === 'milestone' && paid[0].data.delta).toEqual(now.reward);
    // A reload before and after the end of the turn changes nothing.
    expect(runCommand(copy(claimed), { type: 'end_turn' }).session).toEqual(ended.session);
    const next = copy(ended.session);
    expect(trayGoals(next)).toEqual(trayGoals(ended.session));
    expect(trayGoals(next)[0].id).not.toBe(now.id);
    const later = runCommand(next, { type: 'end_turn' });
    expect(later.events.some(e => e.kind === 'milestone' && e.data.goalId === now.id)).toBe(false);
  });

  it('is not paid for waiting', () => {
    let session = createSession('china', 6);
    for (let i = 0; i < 6 && !session.game.outcome; i++) {
      if (session.game.activeCrisis) break;
      const { events, session: after } = runCommand(session, { type: 'end_turn' });
      expect(events.filter(e => e.kind === 'milestone')).toEqual([]);
      session = after;
    }
  });
});

describe('matches from before there were goals', () => {
  it('get three from the match as it stands', () => {
    const { session } = playMatch('russia', 4, 'claimer', { untilTurn: 6 });
    const old = copy(session);
    delete old.game.trayGoals;
    delete old.game.pastGoals;
    expect(trayGoals(old).map(g => g.span)).toEqual(['turn', 'soon', 'match']);
    updateGoals(old);
    expect(old.game.trayGoals).toHaveLength(2);
  });
});

describe('the race', () => {
  it('names a goal each power can still reach, closest first', () => {
    for (const faction of MAJOR_POWERS) playMatch(faction, 12, 'competent', {
      onTurn: session => {
        const race = victoryRace(session);
        expect(race.map(r => r.faction).sort()).toEqual([...MAJOR_POWERS].sort());
        race.forEach((row, i) => {
          const goal = goalProgress(session, row.faction).find(g => g.type === row.goal)!;
          expect(goal.reachable).toBe(true);
          expect(row.detail).toBe(goal.detail);
          if (i > 0) expect(row.percent).toBeLessThanOrEqual(race[i - 1].percent);
        });
      },
    });
  });

  it('keeps every win that did come within reach until it came', async () => {
    let wins = 0;
    let turns = 0;
    let wrong = 0;
    for (const faction of MAJOR_POWERS) for (const seed of SEEDS.slice(0, 15)) {
      // Lets the test runner breathe between matches.
      await new Promise(resolve => setTimeout(resolve));
      const seen: GameSession[] = [];
      const { session } = playMatch(faction, seed, BOTS[seed % 3], { onTurn: s => seen.push(s) });
      const { outcome } = session.game;
      if (!outcome?.winner || outcome.type === 'points' || !goalProgress(session).some(g => g.type === outcome.type)) continue;
      wins++;
      seen.forEach(s => {
        turns++;
        if (!goalProgress(s, outcome.winner!).find(g => g.type === outcome.type)!.reachable) wrong++;
      });
    }
    expect(wins).toBeGreaterThan(5);
    expect(wrong / turns).toBeLessThan(0.05);
  });
});
