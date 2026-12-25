import { describe, expect, it, vi } from 'vitest';
import { runCommand } from '../../src/game/commands';
import { finishLines, finishLinesOf } from '../../src/game/finishLine';
import { openFlashpoints } from '../../src/game/flashpoints';
import { catchable, raceSummary, trayGoals, updateGoals, victoryRace } from '../../src/game/goals';
import type { TrayGoal } from '../../src/game/goals';
import { grandProjectCost, grandProjectViews, stepGrandProjects } from '../../src/game/grandProjects';
import { openOpportunities } from '../../src/game/opportunities';
import { emit } from '../../src/game/events';
import { trackOf } from '../../src/game/history';
import { RULES, ambitionOf } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { campaignOptions, checkAnswer } from '../../src/game/support';
import { claimableZones } from '../../src/game/threats';
import { calculateVictoryPoints } from '../../src/game/state';
import { MAJOR_POWERS, finalTable, forceStrength, goalProgress, leadingGoal, standings } from '../../src/game/victory';
import { checkZoneAction } from '../../src/game/zoneActions';
import { at, meet } from '../ambitions/helpers';
import { playMatch } from '../engine/bots';
import type { BotName } from '../engine/bots';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 600_000, hookTimeout: 60_000 });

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
    case 'campaign': case 'vote': return campaignOptions(game, me).some(o => o.zoneId === task.zoneId);
    case 'answer': return checkAnswer(game, me, task.zoneId).ok && game.zones[task.zoneId].controller === me;
    default: return turns >= 1;
  }
};

describe('the finish lines that screens share', () => {
  it('are worked out once for a session, and again for the one an order returns', () => {
    const s = at(10);
    meet(s, 'eu', 'economic');
    updateGoals(s);
    trackOf(s.game).streaks.eu = { economic: 1 };
    s.game.factions.usa.resources.influencePoints = 100;
    const before = finishLinesOf(s);
    expect(before.length).toBeGreaterThan(0);
    expect(finishLinesOf(s)).toBe(before);
    const { session, ok } = runCommand(s, { type: 'call_session', target: 'eu' });
    expect(ok).toBe(true);
    const after = finishLinesOf(session);
    expect(after).not.toBe(before);
    expect(after).toEqual(finishLines(session));
    expect(after).not.toEqual(before);
  });

  it('are what finishLines says, all through a match', () => {
    MAJOR_POWERS.forEach((faction, i) => {
      playMatch(faction, 7 + i, 'competent', {
        // The bots play on the session they are given, so each turn is looked at as the store would publish it: as a new object.
        onTurn: session => {
          const published = copy(session);
          expect(finishLinesOf(published)).toEqual(finishLines(session));
        },
      });
    });
  });
});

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
          // Whatever it is: it can still be reached, or it says that the match is lost on points.
          const aim = goalProgress(session).find(g => match.task.kind === 'match' && g.type === match.task.goal)!;
          expect(aim.reachable, where).toBe(true);
          const said = ambitionOf(game, faction);
          if (match.place === 'ambition') expect(said, where).toBeUndefined();
          else if (/^Overtake/.test(match.title)) expect(match.need - 1 - match.have, where).toBeLessThanOrEqual(catchable(game));
          else if (!said && !/^(Points are as good as lost|You are)/.test(match.text) && !aim.met) expect(aim.type).toBe(leadingGoal(goalProgress(session)).type);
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
  it('shows the real standing from turn 1, leader first', () => {
    for (const faction of MAJOR_POWERS) playMatch(faction, 12, 'competent', {
      onTurn: session => {
        const { game } = session;
        const race = victoryRace(session);
        expect(race.map(r => r.faction)).toEqual(standings(game).map(r => r.faction));
        race.forEach(row => {
          const goal = goalProgress(session, row.faction).find(g => g.type === row.goal)!;
          expect(goal.reachable).toBe(true);
          expect(row.detail).toBe(goal.detail);
          expect(row.points).toBe(game.factions[row.faction].victoryPoints);
          expect(row.points + row.pending).toBe(calculateVictoryPoints(game, row.faction));
          expect(Math.abs(row.parts.reduce((sum, p) => sum + p.points, 0) - row.points - row.pending)).toBeLessThanOrEqual(2);
          expect(row.before === null).toBe(game.turn <= 2);
        });
        // Twice the points stand twice as far along the track.
        const [a, b] = [race[0], race[3]];
        expect(a.percent / (a.points + a.pending)).toBeCloseTo(b.percent / (b.points + b.pending), 2);
        const { title, text } = raceSummary(session);
        expect(`${title} ${text}`).not.toMatch(/undefined|NaN/);
        const gap = Math.abs(race[0].points - (race[0].faction === faction ? race[1] : race.find(r => r.faction === faction)!).points);
        if (gap > 0) expect(title).toContain(String(gap));
        expect(title.startsWith('You lead')).toBe(race[0].faction === faction && gap > 0);
      },
    });
  });

  it('spreads the powers out on the first turn, and moves with an order', () => {
    const session = createSession('usa', 5);
    const race = victoryRace(session);
    expect(race[0].percent - race[3].percent).toBeGreaterThan(30);
    const [now] = trayGoals(session);
    const after = victoryRace(runCommand(session, { type: 'zone_action', actionId: 'claim', zoneId: now.zoneId! }).session);
    const mine = (rows: typeof race) => rows.find(r => r.faction === 'usa')!;
    expect(mine(after).pending).toBeGreaterThan(0);
    expect(mine(after).percent).toBeGreaterThan(mine(race).percent);
  });

  it('keeps every win that did come within reach until it came', async () => {
    let wins = 0;
    let turns = 0;
    let wrong = 0;
    for (const faction of MAJOR_POWERS) for (const seed of SEEDS.slice(0, 15)) {
      // Lets the test runner breathe between matches.
      await new Promise(resolve => setTimeout(resolve));
      const seen: GameSession[] = [];
      const { session } = playMatch(faction, seed, 'competent', { difficulty: 'observer', onTurn: s => seen.push(s) });
      const { outcome } = session.game;
      if (!outcome?.winner || outcome.type === 'points' || !goalProgress(session).some(g => g.type === outcome.type)) continue;
      wins++;
      seen.forEach(s => {
        turns++;
        if (!goalProgress(s, outcome.winner!).find(g => g.type === outcome.type)!.reachable) wrong++;
      });
    }
    expect(wins).toBeGreaterThanOrEqual(3);
    expect(wrong / turns).toBeLessThan(0.05);
  });
});

describe('the final table', () => {
  it('has the winner on top, whoever has the most points', () => {
    const { game } = createSession('china', 3);
    expect(finalTable(game).map(r => r.faction)).toEqual(standings(game).map(r => r.faction));
    expect(finalTable(game).some(r => r.winner)).toBe(false);
    const last = standings(game)[3].faction;
    game.outcome = { result: 'defeat', type: 'economic', winner: last, runnerUp: null, margin: 0, turn: 9 };
    const table = finalTable(game);
    expect(table[0]).toMatchObject({ faction: last, winner: true });
    expect(table.slice(1).map(r => r.points)).toEqual(standings(game).slice(0, 3).map(r => r.points));
    expect(table.slice(1).some(r => r.winner)).toBe(false);
  });
});

describe('a zone won by a vote', () => {
  it('does not bring the military goal closer', () => {
    const session = createSession('usa', 3);
    const military = () => goalProgress(session).find(g => g.type === 'military')!;
    const before = { ...military(), force: forceStrength(session.game, 'usa') };
    emit(session.game, {
      kind: 'capture', actor: 'usa', target: 'russia', zoneId: 'fram_strait', title: 'x', text: 'x', data: { previousOwner: 'russia', peaceful: true },
    });
    expect({ ...military(), force: forceStrength(session.game, 'usa') }).toEqual(before);
  });
});

describe('staying in the match', () => {
  const inTrouble = (change: (s: GameSession) => void): GameSession => {
    const { session } = playMatch('usa', 4, 'claimer', { untilTurn: 5 });
    const s = copy(session);
    s.game.activeCrisis = null;
    s.game.nuclearPrompt = null;
    change(s);
    return s;
  };

  it('comes first at 1% legitimacy, with an order that helps now', () => {
    let s = inTrouble(x => { x.game.factions.usa.resources.legitimacy = 1; });
    for (let i = 0; i < 3; i++) {
      const [goal] = trayGoals(s);
      const have = s.game.factions.usa.resources.legitimacy;
      expect(goal).toMatchObject({ span: 'turn', status: 'open', title: 'Save your government', task: { kind: 'survive', threat: 'regime_collapse' } });
      expect(goal.text).toContain(`Legitimacy is ${Math.floor(have)}%`);
      expect(goal.have).toBe(Math.floor(have));
      const [, gain] = /Best now: .*\+(\d+)\.$/.exec(goal.text)!;
      // The order it names is open, and it brings what it says.
      const { game } = s;
      const orders = [
        ...['patrol', 'negotiate'].flatMap(actionId => Object.keys(game.zones).map(zoneId => ({ type: 'zone_action', actionId, zoneId }))),
        ...['arctic_council_motion', 'diplomatic_protest'].flatMap(actionId => Object.keys(game.factions).map(target => ({ type: 'policy', actionId, target }))),
        ...openOpportunities(game).flatMap(o => o.options
          // A gamble is no help to a government at 1%.
          .filter(p => !p.effects.some(e => e.kind === 'gamble')).map(p => ({ type: 'take_opportunity', opportunityId: o.id, optionId: p.id }))),
      ] as Parameters<typeof runCommand>[1][];
      const gains = orders.map(order => runCommand(s, order)).filter(r => r.ok)
        .map(r => ({ r, by: r.session.game.factions.usa.resources.legitimacy - have }));
      const best = Math.max(...gains.map(g => g.by));
      expect(best).toBe(Number(gain));
      s = gains.find(g => g.by === best)!.r.session;
    }
    expect(trayGoals(s)[0].text).toContain('You have no actions left this turn');
  });

  it('warns when the end of this turn would bring the government down', () => {
    const s = inTrouble(x => {
      x.game.factions.usa.resources.legitimacy = 1;
      Object.assign(x.game.relations.find(r => r.factions.includes('usa') && r.factions.includes('russia'))!, { tensionLevel: 'conflict', tensionValue: 49 });
      x.game.nuclearReadiness = 'defcon1';
      x.game.track!.lastReadiness = 'defcon1';
    });
    expect(trayGoals(s)[0].text).toMatch(/It reaches 0 when this turn ends.*DEFCON 1 takes \d+ when this turn ends/);
  });

  it('comes first near a nuclear war, a lost foothold and the end of the ice', () => {
    const nuclear = trayGoals(inTrouble(x => {
      Object.assign(x.game.relations.find(r => r.factions.includes('usa') && r.factions.includes('russia'))!, { tensionLevel: 'conflict', tensionValue: 30 });
      x.game.nuclearReadiness = 'defcon2';
    }))[0];
    expect(nuclear).toMatchObject({ title: 'Step back from nuclear war', task: { threat: 'nuclear_apocalypse' } });
    expect(nuclear.text).toMatch(/because of Russia.*Best now: /);

    const ice = trayGoals(inTrouble(x => { x.game.globalIceExtent = 9; }))[0];
    expect(ice).toMatchObject({ title: 'Win before the ice is gone', task: { threat: 'climate_catastrophe' } });
    expect(ice.text).toContain('Ice at 9%');

    const last = trayGoals(inTrouble(x => {
      const { game } = x;
      const [keep, ...lost] = Object.values(game.zones).filter(z => z.controller === 'usa');
      lost.forEach(z => { z.controller = null; });
      game.factions.usa.controlledZones = [keep.id];
      game.militaryUnits = game.militaryUnits.filter(u => u.owner !== 'usa');
    }))[0];
    expect(last).toMatchObject({ title: 'Keep your foothold in the Arctic', task: { threat: 'total_defeat' } });
    expect(last.text).toMatch(/You have 1 zone, 0 units.*Best now: /);
  });

  it('gives way to the ordinary goal when the danger is over', () => {
    const s = inTrouble(x => { x.game.factions.usa.resources.legitimacy = 1; });
    s.game.factions.usa.resources.legitimacy = 60;
    expect(trayGoals(s)[0].task.kind).not.toBe('survive');
  });
});

describe('a goal that goes out of reach', () => {
  it('names the order that took the money, and offers another goal at once', () => {
    const session = createSession('usa', 5);
    const { game } = session;
    const [claim] = trayGoals(session);
    expect(claim.task.kind).toBe('claim');
    game.turn = 2;
    stepGrandProjects(game);
    game.turn = 1;
    Object.assign(game.factions.usa.resources, { influencePoints: 45, economicOutput: 250 });
    const project = grandProjectViews(game).find(v => (grandProjectCost(game, 'usa', v.info.id).ip ?? 0) > 0 && v.check.ok)!;
    const after = runCommand(session, { type: 'fund_project', projectId: project.info.id }).session;
    after.game.factions.usa.resources.influencePoints = Math.min(20, after.game.factions.usa.resources.influencePoints);
    const [next] = trayGoals(after);
    expect(next.insteadOf?.title).toBe(claim.title);
    expect(next.insteadOf?.reason.toLowerCase()).toContain(`you spent the influence on the ${project.info.name.toLowerCase()}. it needs 25`);
    expect(next.status).toBe('open');
    expect(next.reward).toBeUndefined();
    expect(next.id).not.toBe(claim.id);
    // The replacement pays nothing, so it changes nothing about the match.
    const ended = runCommand(after, { type: 'end_turn' });
    expect(ended.events.some(e => e.kind === 'milestone' && e.data.goalId === next.id)).toBe(false);
  });

  it('says where the last action went', () => {
    let session = createSession('usa', 5);
    const [claim] = trayGoals(session);
    for (let i = 0; i < 3; i++) {
      const order = Object.keys(session.game.zones).map(zoneId => ({ type: 'zone_action', actionId: 'extract', zoneId }) as const)
        .find(o => runCommand(session, o).ok) ?? { type: 'policy', actionId: 'shipping_investment' } as const;
      session = runCommand(session, order).session;
    }
    const [goal] = trayGoals(session);
    expect(goal.insteadOf ?? goal).toMatchObject({ title: claim.title, reason: expect.stringMatching(/^Your last action went to the /) });
  });

  it('always has a reason, in whole matches', () => {
    let missed = 0;
    for (const faction of MAJOR_POWERS) for (const seed of [21, 22]) {
      playMatch(faction, seed, 'competent', {
        onTurn: session => {
          // Spends the turn on whatever is open, and looks at the tray after every order.
          let now = session;
          for (const zoneId of Object.keys(now.game.zones)) for (const actionId of ['extract', 'fortify', 'pressure'] as const) {
            const result = runCommand(now, { type: 'zone_action', actionId, zoneId });
            if (!result.ok) continue;
            now = result.session;
            trayGoals(now).slice(0, 2).forEach(goal => {
              const reason = goal.insteadOf?.reason ?? goal.reason;
              if (goal.status === 'missed') expect(reason).toBeTruthy();
              if (!reason) return;
              missed++;
              expect(reason).toMatch(/^[A-Z].*\.$/);
              expect(reason).not.toMatch(/undefined|NaN| {2}/);
            });
          }
        },
      });
    }
    expect(missed).toBeGreaterThan(20);
  });
});
