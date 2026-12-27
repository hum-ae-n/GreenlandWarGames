import { describe, expect, it, vi } from 'vitest';
import { hasCard } from '../../src/game/acts';
import { declareAmbition } from '../../src/game/ambitions';
import type { AmbitionId } from '../../src/game/ambitions';
import { previewCommand, runCommand } from '../../src/game/commands';
import { drainEvents } from '../../src/game/events';
import { announceCountdown, callSession, finishLines, sessionCost, stepSessions } from '../../src/game/finishLine';
import { trackOf } from '../../src/game/history';
import { RULES, needOf } from '../../src/game/rules';
import { MAJOR_POWERS, evaluateEnd, updateStreaks } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { at, copy, meet, playDeclared } from './helpers';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 600_000 });

const RIVAL_GOALS: AmbitionId[] = ['hegemonic', 'economic', 'diplomatic', 'military', 'nobel_peace'];

describe('the countdown', () => {
  it('uses the words everybody has to read the same way', () => {
    const s = at(12);
    declareAmbition(s, 'eu', 'diplomatic');
    meet(s, 'eu', 'diplomatic');
    expect(finishLines(s)[0]).toMatchObject({
      faction: 'eu', mine: false, type: 'diplomatic', running: true, turnsLeft: 2, held: 0, needed: 2, title: 'The EU wins in 2 turns: Grand Alliance',
    });
    updateStreaks(s);
    s.game.turn++;
    expect(finishLines(s)[0]).toMatchObject({ turnsLeft: 1, title: 'The EU wins this turn: Grand Alliance' });
  });

  it.each(RIVAL_GOALS)('runs down to the turn %s is won, with and without a declaration', id => {
    for (const faction of ['russia', 'usa'] as const) for (const declared of [false, true]) {
      const s = at(12);
      if (declared) declareAmbition(s, faction, id);
      meet(s, faction, id);
      const { needed } = { needed: needOf(s.game, faction).turns[id] };
      for (let held = 0; held < needed; held++) {
        const line = finishLines(s).find(l => l.faction === faction);
        const left = needed - held;
        if (left > 3) expect(line).toBeUndefined();
        else expect(line, `${faction} ${id} ${held}`).toMatchObject({ type: id, turnsLeft: left, held, needed, running: true });
        expect(evaluateEnd(s)).toBeNull();
        updateStreaks(s);
        s.game.turn++;
      }
      expect(evaluateEnd(s)).toMatchObject({ winner: faction, type: id });
    }
  });

  it('always names the session, and at most one more thing that helps', () => {
    RIVAL_GOALS.forEach(id => (['russia', 'china', 'eu'] as const).forEach(f => {
      const s = at(12);
      meet(s, f, id);
      updateStreaks(s);
      const line = finishLines(s).find(l => l.faction === f && l.type === id);
      if (!line) return;
      expect(line.help.length).toBeLessThanOrEqual(2);
      expect(line.help[0]).toMatchObject({ label: 'Emergency session', price: '1 AP, 25 influence', ok: true, command: { type: 'call_session', target: f } });
      line.help.forEach(h => {
        expect(`${h.label} ${h.price}`).not.toMatch(/undefined|NaN/);
        if (h.ok && h.command) expect(previewCommand(s, h.command).ok, h.label).toBe(true);
        if (!h.ok) expect(h.reason).toBeTruthy();
      });
    }));
  });

  it('tells the player what is missing, and stays quiet about guesses', () => {
    const s = at(12);
    declareAmbition(s, 'usa', 'diplomatic');
    expect(finishLines(s).every(l => l.mine)).toBe(true);
    const [mine] = finishLines(s);
    if (mine) expect(mine).toMatchObject({ mine: true, running: false });
  });

  it('is empty after the match and when the win would come too late', () => {
    const s = at(20);
    declareAmbition(s, 'eu', 'economic');
    meet(s, 'eu', 'economic');
    expect(finishLines(s)).toEqual([]);
    trackOf(s.game).streaks.eu = { economic: 1 };
    expect(finishLines(s)).toHaveLength(1);
    s.game.outcome = { result: 'defeat', type: 'points', winner: 'eu', runnerUp: null, margin: 1, turn: 20 };
    expect(finishLines(s)).toEqual([]);
  });

  it('says that a clock has stopped, and what brings it back', () => {
    const s = at(12);
    meet(s, 'russia', 'economic');
    updateStreaks(s);
    trackOf(s.game).income.russia = 10;
    trackOf(s.game).streaks.russia = { economic: 2 };
    expect(finishLines(s)[0]).toMatchObject({ running: false, turnsLeft: 1, title: 'Russia is stopped, for now: Economic Leadership' });
  });
});

describe('a clock that is pushed back (ISS-339)', () => {
  const nextTurn = (s: ReturnType<typeof at>, session?: FactionId): void => {
    if (session) callSession(s.game, session, 'eu');
    updateStreaks(s);
    announceCountdown(s);
    drainEvents(s.game);
    s.game.turn++;
    s.game.usedThisTurn = [];
  };
  const title = (s: ReturnType<typeof at>): string => finishLines(s).find(l => l.faction === 'eu')!.title;

  it('says who did it and the new date, and never "this turn" twice without a reason', () => {
    const s = at(12);
    declareAmbition(s, 'eu', 'economic');
    meet(s, 'eu', 'economic');
    drainEvents(s.game);
    nextTurn(s);
    while (!title(s).includes('this turn')) nextTurn(s);
    const before = s.game.turn;
    nextTurn(s, 'russia');
    expect(title(s)).toBe(`Russia bought a turn. The EU now wins tonight, turn ${before + 1}: Economic Leadership`);
    nextTurn(s, 'usa');
    expect(title(s)).toBe(`You bought a turn. The EU now wins tonight, turn ${before + 2}: Economic Leadership`);
    // The player's own session counts at once.
    const { session, ok } = runCommand(s, { type: 'call_session', target: 'eu' });
    expect(ok).toBe(true);
    expect(title(session)).toBe(`You bought a turn. The EU now wins on turn ${before + 3}: Economic Leadership`);
  });

  it('has a reason of its own when the clock had to begin again', () => {
    const s = at(12);
    declareAmbition(s, 'eu', 'economic');
    meet(s, 'eu', 'economic');
    nextTurn(s);
    const said = title(s);
    trackOf(s.game).income.eu = 5;
    nextTurn(s);
    trackOf(s.game).income.eu = needOf(s.game, 'eu').economicIncome;
    nextTurn(s);
    expect(said).toMatch(/^The EU wins/);
    expect(title(s)).toMatch(/^The clock had to start again\. The EU now wins /);
  });

  it('holds in whole matches', async () => {
    let moved = 0;
    for (const faction of MAJOR_POWERS) for (let seed = 21; seed <= 24; seed++) {
      await new Promise(resolve => setTimeout(resolve));
      let last: Record<string, string> = {};
      playDeclared(faction, seed, s => {
        const now: Record<string, string> = {};
        finishLines(s).filter(l => !l.mine && l.running).forEach(l => {
          now[l.faction + l.type] = l.title;
          if (/bought a turn|start again/.test(l.title)) moved++;
          if (/this turn/.test(l.title)) expect(last[l.faction + l.type] ?? '', `${faction} ${seed}, turn ${s.game.turn}: ${l.title}`).not.toMatch(/this turn|tonight/);
        });
        last = now;
      });
    }
    expect(moved).toBeGreaterThan(0);
  });
});

describe('the emergency session', () => {
  const near = (target: FactionId = 'eu') => {
    const s = at(12);
    declareAmbition(s, target, 'economic');
    meet(s, target, 'economic');
    trackOf(s.game).streaks[target] = { economic: 1 };
    drainEvents(s.game);
    return s;
  };

  it('sets the clock back by exactly one turn, once a turn, and gets dearer', () => {
    let s = near();
    const before = finishLines(s)[0].turnsLeft;
    for (let i = 0; i < 3; i++) {
      s.game.factions.usa.resources.influencePoints = 200;
      const { cost } = previewCommand(s, { type: 'call_session', target: 'eu' });
      expect(cost).toEqual({ ap: 1, ip: RULES.session.ip + i * RULES.session.again });
      const { session, ok, events } = runCommand(s, { type: 'call_session', target: 'eu' });
      expect(ok).toBe(true);
      expect(session.game.factions.usa.resources.influencePoints).toBe(200 - cost.ip!);
      expect(events[0]).toMatchObject({ kind: 'world', actor: 'usa', target: 'eu', data: { eventId: 'emergency_session' } });
      expect(finishLines(session)[0].turnsLeft).toBe(before + 1);
      expect(runCommand(session, { type: 'call_session', target: 'eu' }).ok).toBe(false);
      // The next turn: the condition still holds, so the clock is where it was.
      updateStreaks(session);
      drainEvents(session.game);
      session.game.turn++;
      session.game.usedThisTurn = [];
      session.game.actionPoints = {};
      expect(finishLines(session)[0].turnsLeft).toBe(before);
      s = session;
    }
  });

  it('is refused when no clock runs, and against oneself', () => {
    const s = at(12);
    expect(previewCommand(s, { type: 'call_session', target: 'eu' }).ok).toBe(false);
    expect(previewCommand(near('usa'), { type: 'call_session', target: 'usa' }).ok).toBe(false);
    expect(previewCommand(near(), { type: 'call_session', target: 'norway' }).ok).toBe(false);
  });

  it('is open to rivals on the same terms, one a turn, and only for a reason', () => {
    let called = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = at(12, 'usa', seed);
      declareAmbition(s, 'usa', 'economic');
      meet(s, 'usa', 'economic');
      trackOf(s.game).streaks.usa = { economic: 1 };
      drainEvents(s.game);
      const purse = Object.fromEntries(MAJOR_POWERS.map(f => [f, s.game.factions[f].resources.influencePoints]));
      const price = sessionCost(s.game, 'usa');
      stepSessions(s.game);
      const events = drainEvents(s.game).filter(e => e.kind === 'world' && e.data.eventId === 'emergency_session');
      expect(events.length).toBeLessThanOrEqual(1);
      if (events.length === 0) continue;
      called++;
      const by = events[0].actor as FactionId;
      expect(by).not.toBe('usa');
      expect(s.game.factions[by].resources.influencePoints).toBe(purse[by] - price.ip!);
      expect(s.game.actionPoints![by]).toBe(RULES.actionPoints - 1);
      expect(finishLines(s)[0]).toMatchObject({ mine: true, turnsLeft: 2 });
    }
    expect(called).toBeGreaterThan(10);
    expect(called).toBeLessThan(40);
    // Nobody who leads the table objects before the last turn.
    const early = at(12);
    MAJOR_POWERS.forEach(f => { early.game.factions[f].victoryPoints = f === 'usa' ? 0 : 200; });
    meet(early, 'usa', 'economic');
    trackOf(early.game).streaks.usa = { economic: 1 };
    for (let i = 0; i < 50; i++) stepSessions(early.game);
    expect(early.game.sessions).toBeUndefined();
  });
});

describe('the card', () => {
  it('comes once, and not on a turn that has one already', () => {
    expect(hasCard('final_countdown')).toBe(true);
    const s = at(13);
    meet(s, 'eu', 'economic');
    updateStreaks(s);
    drainEvents(s.game);
    const told = (turn: number): number => {
      s.game.turn = turn;
      announceCountdown(s);
      return drainEvents(s.game).filter(e => e.kind === 'world' && e.data.eventId === 'final_countdown').length;
    };
    expect(told(14)).toBe(0);
    s.game.pact = { against: 'eu', members: ['usa', 'china'], startedTurn: 12 };
    expect(told(11)).toBe(0);
    expect(told(12)).toBe(1);
    expect(told(13)).toBe(0);
  });
});

describe('whole matches', () => {
  it.each(MAJOR_POWERS)('nobody wins early without a countdown, or on another turn than it said, as %s', async faction => {
    for (let seed = 1; seed <= 10; seed++) {
      // Lets the test runner breathe between matches.
      await new Promise(resolve => setTimeout(resolve));
      const claims: { turn: number; faction: FactionId; type: string; turnsLeft: number; running: boolean; needed: number }[] = [];
      const { session, events, problems } = playDeclared(faction, seed, s => {
        expect(evaluateEnd(s)).toBeNull();
        finishLines(s).forEach(l => {
          expect(`${l.title} ${l.text}`).not.toMatch(/undefined|NaN|null|\.\./);
          expect(l.turnsLeft).toBeGreaterThanOrEqual(1);
          expect(l.turnsLeft).toBeLessThanOrEqual(3);
          if (!l.mine) expect(l.help.length).toBeGreaterThan(0);
          if (l.running || l.held > 0) claims.push({ turn: s.game.turn, ...l });
        });
      });
      const where = `${faction} ${seed}`;
      expect(problems, where).toEqual([]);
      const { winner, type, turn } = session.game.outcome!;
      const cards = events.filter(e => e.kind === 'world' && e.data.eventId === 'final_countdown');
      expect(cards.length, where).toBeLessThanOrEqual(1);
      cards.forEach(card => expect(events.some(e => e.turn === card.turn && e.kind === 'world' && /^act_|pact_formed/.test(e.data.eventId)), where).toBe(false));
      if (!['hegemonic', 'economic', 'diplomatic', 'military', 'scientific', 'nobel_peace'].includes(type)) continue;
      expect(turn, where).toBeGreaterThan(RULES.end.fromTurn);
      const said = claims.filter(c => c.faction === winner && c.type === type);
      // One line for each power: with two clocks due on the same evening it names one of them, and the other may be the one that counts.
      const tonight = claims.filter(c => c.faction === winner && c.turn === turn);
      expect(said.find(c => c.turn === turn) ?? tonight[0], where).toMatchObject({ turnsLeft: 1 });
      // A session or a declaration can move the clock, but it never wins earlier than it said with the same number of turns to hold.
      const { needed } = said[said.length - 1];
      said.filter(c => c.needed === needed).forEach(c => expect(turn, where).toBeGreaterThanOrEqual(c.turn + c.turnsLeft - 1));
    }
  });

  it('that were saved before there were ambitions play on to the end', () => {
    MAJOR_POWERS.forEach((faction, i) => {
      let old = null as ReturnType<typeof copy> | null;
      playDeclared(faction, 30 + i, s => { if (s.game.turn === 11) old ??= copy(s); });
      if (!old) return;
      const { game } = old as ReturnType<typeof copy>;
      delete game.ambitions;
      delete game.sessions;
      delete game.countdownTold;
      const { session, problems } = playDeclared(faction, 30 + i, undefined, { from: old });
      expect(problems).toEqual([]);
      expect(session.game.outcome).toBeTruthy();
      expect(Object.keys(session.game.ambitions ?? {}).length).toBeGreaterThanOrEqual(3);
    });
  });
});
