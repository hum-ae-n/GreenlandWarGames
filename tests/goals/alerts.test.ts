import { describe, expect, it } from 'vitest';
import { alertsFor } from '../../src/features/goals/alerts';
import { isNewWarning } from '../../src/features/goals/firstSeen';
import { runCommand } from '../../src/game/commands';
import { trayGoals } from '../../src/game/goals';
import type { TrayGoal } from '../../src/game/goals';
import { RULES } from '../../src/game/rules';
import { createSession } from '../../src/game/session';
import type { GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';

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

  it('puts the vote of this turn first, then the crisis, and an offer that can wait last', () => {
    const session = at(8);
    const [first, second] = mine(session);
    offer(session, 10);
    campaign(session, second, 'russia', 10);
    crisis(session, 8);
    campaign(session, first, 'china', 70);
    expect(alertsFor(session).map(a => [a.kind, a.last])).toEqual([['vote', true], ['crisis', true], ['vote', false], ['offer', false]]);
  });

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
    expect(vote.title).toBe(`${name} votes on turn ${vote.vote!.turn}: China 35%`);
    expect(vote.text).toBe("At 100 the zone is China's. 2 answers end it.");
    expect(vote.vote).toMatchObject({ by: 'china', support: 35, ok: true });
    expect(vote.zoneId).toBe(zone);
  });

  it('says so when it is the last turn before the vote', () => {
    const session = at(8);
    campaign(session, mine(session)[0], 'china', 70);
    const [vote] = alertsFor(session);
    expect(vote).toMatchObject({ last: true });
    expect(vote.title).toMatch(/votes when this turn ends: China 70%$/);
  });

  it('keeps the button honest: no answer without an action point', () => {
    const session = at(8);
    campaign(session, mine(session)[0], 'china', 70);
    session.game.actionPoints = Object.fromEntries(Object.keys(session.game.factions).map(f => [f, 0])) as never;
    const [vote] = alertsFor(session);
    expect(vote.vote!.ok).toBe(false);
    expect(vote.vote!.reason).toMatch(/No action points left/);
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

  it('are not offered when nobody can pay for an answer', () => {
    const session = at(8);
    campaign(session, mine(session)[0], 'china', 70);
    session.game.factions.usa.resources.influencePoints = 0;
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
    missed.forEach(g => expect(g.next).toBe('You have no action points left. End the turn to get a new goal.'));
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
