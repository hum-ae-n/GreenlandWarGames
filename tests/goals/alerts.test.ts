import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOST_LINES, alertsFor } from '../../src/features/goals/alerts';
import type { HudAlert } from '../../src/features/goals/alerts';
import { isNewWarning } from '../../src/features/goals/firstSeen';
import { runCommand } from '../../src/game/commands';
import { trayGoals } from '../../src/game/goals';
import type { TrayGoal } from '../../src/game/goals';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

const demand = vi.hoisted(() => ({ now: null as null | Record<string, unknown> }));
vi.mock('../../src/game/ultimatum', async original => {
  const real = await original<typeof import('../../src/game/ultimatum')>();
  return { ...real, ultimatumOf: (state: Parameters<typeof real.ultimatumOf>[0]) => demand.now ?? real.ultimatumOf(state) };
});

const mine = ({ game }: GameSession): string[] =>
  Object.values(game.zones).filter(z => z.controller === game.playerFaction).map(z => z.id);

const at = (turn: number): GameSession => {
  const session = createSession('usa', 5);
  Object.assign(session.game, { turn, activeCrisis: null, opportunities: [], flashpoints: [], campaigns: [], trayGoals: undefined, spareGoals: undefined });
  return session;
};

const campaign = (session: GameSession, zoneId: string, by: FactionId, support: number): void => {
  const { game } = session;
  (game.campaigns ??= []).push({ zoneId, by, against: game.playerFaction, support, startedTurn: game.turn - (support >= 70 ? 2 : 1), lastTurn: game.turn - 1 });
};

const crisis = (session: GameSession, dueTurn: number): void => {
  session.game.activeCrisis = {
    id: 'c', type: 'nuclear_accident', title: 'A crisis', description: '', urgency: 'urgent', severity: 'major', turnsToRespond: 1, dueTurn,
    // Put off this turn, so the dialog is closed and the alert speaks for it.
    deferredTurn: session.game.turn, deferred: 1, affectedFactions: ['usa'], choices: [],
  } as unknown as GameSession['game']['activeCrisis'];
};

const offer = (session: GameSession, expiresTurn: number): void => {
  (session.game.opportunities ??= []).push({
    id: `o${expiresTurn}`, templateId: 't', title: 'An offer', text: '', expiresTurn,
    options: [{ id: 'a', label: 'Yes', detail: '', cost: { ap: 1 }, effects: [] }],
  } as never);
};

describe('the alert slot', () => {
  it('is empty when nothing presses', () => {
    expect(alertsFor(at(4))).toEqual([]);
  });

  it('puts the vote of this turn first, then the crisis, and leaves out an offer that can wait', () => {
    const session = at(8);
    const [first, second] = mine(session);
    offer(session, 10);
    campaign(session, second, 'russia', 10);
    crisis(session, 8);
    campaign(session, first, 'china', 70);
    expect(alertsFor(session).map(a => [a.kind, a.last])).toEqual([['vote', true], ['crisis', true]]);
    expect(alertsFor(session)[0].others?.map(a => [a.zoneId, a.last])).toEqual([[second, false]]);
  });

  it('shows an offer on its last turn', () => {
    const session = at(8);
    offer(session, 9);
    expect(alertsFor(session)).toEqual([]);
    offer(session, 8);
    expect(alertsFor(session)).toMatchObject([{ kind: 'offer', last: true, text: 'Last turn to take it' }]);
  });

  it('has one line for each kind, the nearest vote first, and never more than four', () => {
    const session = at(8);
    const { game } = session;
    const contest = (n: number, endsTurn: number): void => {
      (game.flashpoints ??= []).push({ id: `f${n}`, zoneId: Object.keys(game.zones)[n], endsTurn, score: {}, points: 25, prize: '' } as never);
    };
    // A busy evening: every zone of the player is courted, and eight contests are open.
    const zones = mine(session);
    zones.forEach((id, i) => campaign(session, id, 'china', i === 1 ? 70 : 35));
    [0, 1, 2, 3, 4, 5].forEach(n => contest(n, 11));
    [6, 7].forEach(n => contest(n, 8));
    offer(session, 8);
    crisis(session, 8);
    game.attackPlans = [{ by: 'russia', zoneId: zones[0], turn: game.turn, calmBelow: 0 }];
    const alerts = alertsFor(session);
    expect(alerts).toHaveLength(MOST_LINES);
    expect(new Set(alerts.map(a => a.kind)).size).toBe(MOST_LINES);
    const vote = alerts.find(a => a.kind === 'vote')!;
    expect(vote.zoneId).toBe(zones[1]);
    expect(vote.others).toHaveLength(zones.length - 1);
    const turns = [vote, ...vote.others!].map(a => a.vote!.turn);
    expect(turns).toEqual([...turns].sort((a, b) => a - b));
    // Nothing that this turn decides is dropped for something that can wait.
    expect(alerts.every(a => a.last)).toBe(true);
  });

  it('never has more than four lines in a real match, and says everything it says', () => {
    const all = (alerts: HudAlert[]): HudAlert[] => alerts.flatMap(a => [a, ...(a.others ?? [])]);
    for (const faction of ['russia', 'usa', 'china'] as const) for (let seed = 1; seed <= 2; seed++) playMatch(faction, seed, 'claimer', {
      onTurn: session => {
        const alerts = alertsFor(session);
        expect(alerts.length).toBeLessThanOrEqual(MOST_LINES);
        expect(new Set(alerts.map(a => a.kind)).size).toBe(alerts.length);
        expect(alerts.map(a => a.urgency)).toEqual(alerts.map(a => a.urgency).sort((a, b) => b - a));
        expect(all(alerts).filter(a => a.kind === 'offer' && !a.last)).toEqual([]);
        all(alerts).forEach(a => {
          expect(`${a.title} ${a.text} ${a.more ?? ''}`).not.toMatch(/undefined|NaN/);
          expect(a.text.length).toBeLessThan(90);
          if (!a.vote) return;
          expect(a.text).toMatch(/^Votes (when this turn ends|on turn \d+)\. .+ at \d+ of 100\.$/);
          // The button that is off says why, in a few words.
          expect(a.vote.ok).toBe(a.vote.why === undefined);
          expect((a.vote.why ?? '').length).toBeLessThan(42);
        });
      },
    });
  }, 400_000);

  it('lets a crisis that ends now go before a vote that comes later', () => {
    const session = at(8);
    campaign(session, mine(session)[0], 'china', 35);
    crisis(session, 8);
    expect(alertsFor(session).map(a => a.kind)).toEqual(['crisis', 'vote']);
  });

  it('names the zone, the rival, the support and the turn, and says what is lost', () => {
    const session = at(8);
    const [zone] = mine(session);
    campaign(session, zone, 'china', 35);
    const [vote] = alertsFor(session);
    const { name } = session.game.zones[zone];
    expect(vote.title).toBe(name);
    expect(vote.text).toBe(`Votes on turn ${vote.vote!.turn}. China at 35 of 100.`);
    expect(vote.more).toBe("At 100 the zone is China's. 2 answers end it.");
    expect(vote.vote).toMatchObject({ by: 'china', support: 35, ok: true });
    expect(vote.zoneId).toBe(zone);
  });

  it('says so when it is the last turn before the vote', () => {
    const session = at(8);
    campaign(session, mine(session)[0], 'china', 70);
    const [vote] = alertsFor(session);
    expect(vote).toMatchObject({ last: true });
    expect(vote.text).toBe('Votes when this turn ends. China at 70 of 100.');
  });

  it('never says that nothing helps while an answer would', () => {
    const session = at(8);
    const { resources } = session.game.factions.usa;
    campaign(session, mine(session)[0], 'china', 70);
    Object.assign(resources, { influencePoints: 5, economicOutput: 10 });
    const [broke] = alertsFor(session);
    expect(broke.more).toBe("At 100 the zone is China's. An answer would still help, but the treasury has other plans.");
    // The price in economy stands in for the influence that is missing, and that is what the button names.
    expect(broke.vote!.why).toMatch(/^\d+ economy, you have 10$/);
    Object.assign(resources, { influencePoints: 0, economicOutput: 300 });
    const [rich] = alertsFor(session);
    expect(rich.more).toMatch(/answers? ends? it\.$/);
    expect(rich.vote).toMatchObject({ ok: true, cost: { ap: 1, eo: expect.any(Number) } });
    session.game.actionPoints = { usa: 0 };
    expect(alertsFor(session)[0].more).toMatch(/nobody left to send\.$/);
    session.game.campaigns![0].support = 100;
    expect(alertsFor(session)[0].more).toMatch(/Nothing can stop it now\.$/);
    expect(alertsFor(session)[0].vote!.why).toMatch(/^Too late/);
  });

  it('keeps the button honest: no answer without an action point', () => {
    const session = at(8);
    campaign(session, mine(session)[0], 'china', 70);
    session.game.actionPoints = Object.fromEntries(Object.keys(session.game.factions).map(f => [f, 0])) as never;
    const [vote] = alertsFor(session);
    expect(vote.vote!.ok).toBe(false);
    expect(vote.vote!.why).toBe('No actions left');
  });
});

describe('an attack with a demand behind it', () => {
  afterEach(() => { demand.now = null; });

  const threatened = (answered: string): GameSession => {
    const session = at(8);
    const [zoneId] = mine(session);
    session.game.attackPlans = [{ by: 'russia', zoneId, turn: 8, calmBelow: 0 }];
    offer(session, 8);
    demand.now = { by: 'russia', zoneId, demand: '60 economy', offerId: 'o8', odds: 72, answered };
    return session;
  };

  it('names the price and the odds, leads to the offer, and says it only once', () => {
    const alerts = alertsFor(threatened('open'));
    expect(alerts.map(a => a.kind)).toEqual(['attack']);
    expect(alerts[0]).toMatchObject({ offerId: 'o8', last: true, text: 'Russia demands 60 economy, or attacks (72%)' });
  });

  it('is told to the player also when the goal of the turn already asks for a garrison', () => {
    const session = threatened('open');
    const [zoneId] = mine(session);
    const guard = { status: 'open', task: { kind: 'guard', zoneId, by: 'russia' } } as TrayGoal;
    expect(alertsFor(session, guard).map(a => a.kind)).toEqual(['attack']);
    demand.now = null;
    expect(alertsFor(session, guard).some(a => a.kind === 'attack')).toBe(false);
  });

  it('remembers a no, and leads to the zone then', () => {
    const [first] = alertsFor(threatened('refused'));
    expect(first.offerId).toBeUndefined();
    expect(first.text).toBe('You told Russia no. It attacks when this turn ends: 72%');
  });
});

describe('an answered campaign', () => {
  it('says so on its button, and gives way to a zone that still waits', () => {
    const session = at(8);
    const [first, second] = mine(session);
    campaign(session, first, 'china', 72);
    campaign(session, second, 'china', 70);
    Object.assign(session.game.factions.usa.resources, { influencePoints: 100, economicOutput: 200 });
    const { session: after } = runCommand(session, { type: 'answer_campaign', zoneId: first });
    const [vote] = alertsFor(after);
    expect(vote.zoneId).toBe(second);
    expect(vote.others?.[0].vote?.why).toBe('Answered this turn');
  });
});

describe('goals about a campaign', () => {
  it('ask for an answer that can be given, and are reached by giving it', () => {
    const session = at(8);
    const [zone] = mine(session);
    campaign(session, zone, 'china', 70);
    const [now, soon] = trayGoals(session);
    const goal = [now, soon].find(g => g.task.kind === 'answer')!;
    expect(goal.task).toEqual({ kind: 'answer', zoneId: zone, by: 'china' });
    expect(goal.title).toBe(`Answer the campaign in ${session.game.zones[zone].name}`);

    const { session: after, ok } = runCommand(session, { type: 'answer_campaign', zoneId: zone });
    expect(ok).toBe(true);
    const done = trayGoals(after).slice(0, 2).find(g => g.id === goal.id);
    // Reached and shown as done, or paid already and gone.
    expect(done?.status ?? 'done').toBe('done');
  });

  it('are offered while economy can pay, and not when nothing can', () => {
    const session = at(8);
    campaign(session, mine(session)[0], 'china', 70);
    const { resources } = session.game.factions.usa;
    Object.assign(resources, { influencePoints: 0, economicOutput: 300 });
    expect(trayGoals(session).some(g => g.task.kind === 'answer')).toBe(true);
    resources.economicOutput = 0;
    expect(trayGoals(session).some(g => g.task.kind === 'answer')).toBe(false);
  });
});

describe('a goal that is lost without an action point left', () => {
  const lost = (turn: number): TrayGoal[] => {
    const session = at(turn);
    const [zone] = mine(session);
    campaign(session, zone, 'china', 70);
    const goals = trayGoals(session);
    session.game.trayGoals = goals.slice(0, 2).map(g => ({ ...g })) as never;
    session.game.campaigns = [];
    session.game.actionPoints = Object.fromEntries(Object.keys(session.game.factions).map(f => [f, 0])) as never;
    return trayGoals(session).filter(g => g.status === 'missed');
  };

  it('says that a new one comes when the turn ends', () => {
    const missed = lost(8);
    expect(missed.length).toBeGreaterThan(0);
    missed.forEach(g => expect(g.next).toBe('End the turn for a new one. There is never a shortage.'));
  });

  it('says once that there are no actions left (ISS-242)', () => {
    lost(8).forEach(g => expect(`${g.reason} ${g.next}`.match(/action/g) ?? []).toHaveLength(1));
  });

  it('promises nothing on the last turn', () => {
    lost(RULES.maxTurns).forEach(g => expect(g.next).toBe('This is the last turn, so no new goal comes.'));
  });
});

describe('a warning', () => {
  const warning = (mark: string): TrayGoal => ({ task: { kind: 'survive', threat: 'total_defeat' }, mark } as unknown as TrayGoal);

  it('is new on its first turn only, and again when it changes', () => {
    const { game } = createSession('eu', 91);
    expect(isNewWarning({ ...game, turn: 6 }, warning('low'))).toBe(true);
    expect(isNewWarning({ ...game, turn: 6 }, warning('low'))).toBe(true);
    expect(isNewWarning({ ...game, turn: 7 }, warning('low'))).toBe(false);
    expect(isNewWarning({ ...game, turn: 7 }, warning('low:last'))).toBe(true);
    expect(isNewWarning({ ...game, turn: 8 }, warning('low:last'))).toBe(false);
  });
});
