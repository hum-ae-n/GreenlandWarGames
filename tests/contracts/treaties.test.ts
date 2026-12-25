import { describe, expect, it } from 'vitest';
import { nextTreaty, performPolicy, TREATIES } from '../../src/game/actions';
import { runCommand } from '../../src/game/commands';
import { drainEvents } from '../../src/game/events';
import { collectIncome, incomeForecast } from '../../src/game/forecast';
import { performOperation, suggestForce } from '../../src/game/operations';
import { RULES } from '../../src/game/rules';
import type { GameSession } from '../../src/game/session';
import { newTreaties } from '../../src/game/state';
import {
  checkNotice, checkRenewal, clauseOf, endingTreaties, giveNotice, renewTreaty, signTreaty, stepTreaties, treatiesOf, treatyIncome, treatyPays, TREATY,
} from '../../src/game/treaties';
import { playMatch } from '../engine/bots';
import { must, relation, rich } from '../commands/helpers';

const [COOPERATION, SECURITY, STEWARDSHIP] = TREATIES;
/** Signed by the USA with Norway on turn 2. Nobody has the influence to renew it on the other side. */
const signed = (name: string = COOPERATION, forever = false): GameSession => {
  const s = rich();
  s.game.turn = 2;
  signTreaty(s.game, 'usa', 'norway', name, { forever });
  s.game.factions.norway.resources.influencePoints = 0;
  return s;
};
const viewOf = (s: GameSession, name: string = COOPERATION) => treatiesOf(s.game, 'usa').find(t => t.partner === 'norway' && t.name === name);
const last = 2 + TREATY.turns - 1;
const level = (s: GameSession, tensionLevel: 'cooperation' | 'crisis' | 'conflict'): void => { relation(s, 'usa', 'norway').tensionLevel = tensionLevel; };

describe('the term of a treaty (REQ-029)', () => {
  it('counts down, ends and stops counting', () => {
    const s = signed();
    expect(viewOf(s)).toMatchObject({ turnsLeft: TREATY.turns, notice: false, signedInMatch: true });
    expect(newTreaties(s.game, 'usa')).toBe(1);
    for (let turn = 2; turn <= last; turn++) {
      s.game.turn = turn;
      expect(viewOf(s)?.turnsLeft).toBe(last - turn + 1);
      stepTreaties(s.game);
    }
    expect(viewOf(s)).toBeUndefined();
    expect(newTreaties(s.game, 'usa')).toBe(0);
    expect(newTreaties(s.game, 'norway')).toBe(0);
    expect(s.game.treatyTerms).toEqual([]);
    expect(nextTreaty(s.game, 'usa', 'norway')).toBe(COOPERATION);
    const told = drainEvents(s.game).filter(e => e.kind === 'deal');
    expect(told.map(e => e.turn)).toEqual([last - TREATY.window, last]);
    expect(told[1].title).toMatch(/has ended/);
  });

  it('pays for every one of its turns, the last included', () => {
    const s = signed();
    let paid = 0;
    for (let turn = 2; turn <= last + 2; turn++) {
      s.game.turn = turn;
      stepTreaties(s.game);
      paid += treatyIncome(s.game, 'usa').economicOutput ?? 0;
    }
    expect(paid).toBe(2 * TREATY.turns);
  });

  it('is not cut short while the points are counted', () => {
    const s = signed();
    s.game.treatyTerms![0].endsTurn = RULES.maxTurns;
    s.game.turn = RULES.maxTurns;
    expect(checkRenewal(s.game, 'usa', 'norway', COOPERATION).reason).toMatch(/outlasts the match/);
    stepTreaties(s.game);
    expect(newTreaties(s.game, 'usa')).toBe(1);
  });

  it('treaties from before the match, or without a term, have no end', () => {
    const s = rich();
    relation(s, 'usa', 'russia').treaties.push(SECURITY);
    s.game.turn = 15;
    stepTreaties(s.game);
    const all = treatiesOf(s.game, 'usa');
    expect(all.find(t => t.name === 'NORAD')).toMatchObject({ turnsLeft: null, signedInMatch: false, pays: '' });
    expect(all.find(t => t.name === SECURITY)).toMatchObject({ turnsLeft: null, signedInMatch: true, pays: '+2 readiness' });
    expect(checkRenewal(s.game, 'usa', 'canada', 'NORAD').ok).toBe(false);
    expect(checkNotice(s.game, 'usa', 'canada', 'NORAD').reason).toMatch(/older than this match/);
  });

  it('shows those that end first on top', () => {
    const s = signed();
    s.game.turn = 5;
    signTreaty(s.game, 'usa', 'canada', COOPERATION);
    signTreaty(s.game, 'usa', 'eu', COOPERATION, { forever: true });
    expect(treatiesOf(s.game, 'usa').slice(0, 3).map(t => t.partner)).toEqual(['norway', 'canada', 'eu']);
  });
});

describe('renewal', () => {
  it('is cheap, takes no action point and opens in the last turns only', () => {
    const s = signed();
    expect(checkRenewal(s.game, 'usa', 'norway', COOPERATION).reason).toMatch(new RegExp(`from turn ${last - 1}`));
    s.game.turn = last - 1;
    expect(endingTreaties(s.game, 'usa')).toHaveLength(1);
    const { session, events } = must(s, { type: 'renew_treaty', partner: 'norway', name: COOPERATION });
    expect(session.game.factions.usa.resources.influencePoints).toBe(200 - TREATY.renewal);
    expect(session.game.actionPoints?.usa ?? RULES.actionPoints).toBe(RULES.actionPoints);
    expect(viewOf(session)?.turnsLeft).toBe(2 + TREATY.turns);
    expect(events[0]).toMatchObject({ kind: 'policy', actor: 'usa', target: 'norway', data: { actionId: 'renew_treaty' } });
    expect(runCommand(session, { type: 'renew_treaty', partner: 'norway', name: COOPERATION }).ok).toBe(false);
  });

  it('can drop the end date for a higher price, and then nobody can give notice', () => {
    const s = signed();
    s.game.turn = last;
    expect(TREATY.forever).toBeGreaterThanOrEqual(2 * TREATY.renewal);
    renewTreaty(s.game, 'usa', 'norway', COOPERATION, true);
    expect(s.game.factions.usa.resources.influencePoints).toBe(200 - TREATY.forever);
    expect(viewOf(s)?.turnsLeft).toBeNull();
    expect(checkNotice(s.game, 'usa', 'norway', COOPERATION).ok).toBe(false);
    level(s, 'conflict');
    for (let i = 0; i < 5; i++) { s.game.turn++; stepTreaties(s.game); }
    expect(viewOf(s)).toMatchObject({ turnsLeft: null, notice: false });
  });

  it('is refused in a crisis and to an empty purse', () => {
    const s = signed();
    s.game.turn = last;
    level(s, 'crisis');
    expect(checkRenewal(s.game, 'usa', 'norway', COOPERATION).reason).toMatch(/crisis/);
    level(s, 'cooperation');
    s.game.factions.usa.resources.influencePoints = TREATY.renewal - 1;
    expect(checkRenewal(s.game, 'usa', 'norway', COOPERATION).reason).toMatch(/influence/);
  });

  it('is sometimes paid by the partner, at the same price', () => {
    let renewed = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = signed();
      s.game.rng = { seed, cursor: seed * 7919, nextId: 900 };
      s.game.factions.norway.resources.influencePoints = 80;
      s.game.turn = last;
      stepTreaties(s.game);
      if (viewOf(s)) renewed++;
      expect(s.game.factions.norway.resources.influencePoints).toBe(viewOf(s) ? 80 - TREATY.renewal : 80);
    }
    expect(renewed).toBeGreaterThan(25);
    expect(renewed).toBeLessThan(55);
  });
});

describe('notice', () => {
  it('ends a treaty one turn later, for far less than an attack costs', () => {
    const s = signed();
    const before = structuredClone(s.game.playerReputation!);
    const { session } = must(s, { type: 'give_notice', partner: 'norway', name: COOPERATION });
    expect(viewOf(session)).toMatchObject({ turnsLeft: 2, notice: true, noticeBy: 'usa' });
    expect(relation(session, 'usa', 'norway').tensionValue).toBe(relation(s, 'usa', 'norway').tensionValue + TREATY.noticeTension);
    const rep = session.game.playerReputation!;
    expect(rep.treatiesBroken).toBe(before.treatiesBroken);
    expect(before.reliability - rep.reliability).toBeGreaterThan(0);
    expect(before.reliability - rep.reliability).toBeLessThan(10);
    expect(checkRenewal(session.game, 'usa', 'norway', COOPERATION).ok).toBe(false);
    expect(checkNotice(session.game, 'usa', 'norway', COOPERATION).ok).toBe(false);
    stepTreaties(session.game);
    expect(viewOf(session)).toBeDefined();
    session.game.turn++;
    stepTreaties(session.game);
    expect(viewOf(session)).toBeUndefined();
  });

  it('comes from the partner in a crisis, a turn ahead, and goes away when things calm down', () => {
    const warned = (): GameSession => {
      const s = signed();
      s.game.turn = 4;
      level(s, 'conflict');
      stepTreaties(s.game);
      expect(viewOf(s)).toMatchObject({ notice: true, noticeBy: 'norway' });
      expect(drainEvents(s.game).find(e => e.kind === 'deal')).toMatchObject({ actor: 'norway', target: 'usa', importance: 2, data: { status: 'cancelled' } });
      s.game.turn = 5;
      return s;
    };
    const lost = warned();
    stepTreaties(lost.game);
    expect(viewOf(lost)).toBeUndefined();
    const saved = warned();
    level(saved, 'cooperation');
    stepTreaties(saved.game);
    expect(viewOf(saved)).toMatchObject({ notice: false, turnsLeft: last - 5 + 1 });
  });

  it('neither pays nor counts in a crisis', () => {
    const s = signed();
    level(s, 'crisis');
    expect(treatyIncome(s.game, 'usa')).toEqual({});
    expect(viewOf(s)?.suspended).toBe(true);
    expect(newTreaties(s.game, 'usa')).toBe(0);
  });
});

describe('what it pays', () => {
  it('is different for each kind, the same for both sides, and part of the income', () => {
    expect([COOPERATION, SECURITY, STEWARDSHIP].map(treatyPays)).toEqual(['+1 influence and +2 economy', '+2 readiness', '+1 legitimacy']);
    const s = signed();
    [SECURITY, STEWARDSHIP].forEach(name => signTreaty(s.game, 'usa', 'norway', name));
    const all = { influencePoints: 1, economicOutput: 2, militaryReadiness: 2, legitimacy: 1 };
    expect(treatyIncome(s.game, 'usa')).toEqual(all);
    expect(treatyIncome(s.game, 'norway')).toEqual(all);
    const without = structuredClone(s);
    relation(without, 'usa', 'norway').treaties = ['NATO Ally'];
    const [a, b] = [s, without].map(x => { x.game.factions.usa.resources.economicOutput = 50; return collectIncome(x).delta; });
    expect(a.economicOutput! - b.economicOutput!).toBe(2);
    expect(a.legitimacy! - b.legitimacy!).toBe(1);
  });

  it('the forecast knows of a treaty in its last turn', () => {
    const s = signed();
    s.game.turn = last;
    s.game.factions.usa.resources.economicOutput = 50;
    const forecast = incomeForecast(s);
    stepTreaties(s.game);
    expect(viewOf(s)).toBeUndefined();
    expect(incomeForecast(s)).toEqual(forecast);
  });
});

describe('a treaty torn up by an attack', () => {
  it('leaves no term behind', () => {
    const s = rich();
    signTreaty(s.game, 'usa', 'russia', COOPERATION);
    expect(treatiesOf(s.game, 'usa').some(t => t.partner === 'russia')).toBe(true);
    const zoneId = Object.keys(s.game.zones).find(id => s.game.zones[id].controller === 'russia' && suggestForce(s.game, 'usa', 'strike', id).length > 0)!;
    performOperation(s.game, 'usa', { operation: 'strike', zoneId, unitIds: suggestForce(s.game, 'usa', 'strike', zoneId) });
    expect(relation(s, 'usa', 'russia').treaties).toEqual([]);
    expect(treatiesOf(s.game, 'usa').some(t => t.partner === 'russia')).toBe(false);
    expect(treatyIncome(s.game, 'usa')).toEqual({});
    stepTreaties(s.game);
    expect(s.game.treatyTerms).toEqual([]);
    // Signed again later, it starts from the beginning.
    s.game.turn = 9;
    signTreaty(s.game, 'usa', 'russia', COOPERATION);
    expect(treatiesOf(s.game, 'usa').find(t => t.partner === 'russia')?.turnsLeft).toBe(TREATY.turns);
  });
});

describe('small print', () => {
  it('never says the same thing twice before all of it was read', () => {
    const s = rich();
    const partners = ['norway', 'canada', 'eu', 'denmark', 'russia', 'china'] as const;
    TREATIES.forEach(name => {
      drainEvents(s.game);
      partners.forEach(p => {
        const r = relation(s, 'usa', p);
        while (nextTreaty(s.game, 'usa', p) !== name) r.treaties.push(nextTreaty(s.game, 'usa', p)!);
        Object.assign(r, { tensionLevel: 'cooperation', tensionValue: 0 });
        s.game.playerReputation!.overallReputation = 100;
        for (let i = 0; i < 40 && !r.treaties.includes(name); i++) {
          s.game.usedThisTurn = [];
          performPolicy(s.game, 'usa', 'propose_treaty', p);
        }
        signTreaty(s.game, 'usa', p, name);
      });
      const jokes = drainEvents(s.game).flatMap(e => (e.kind === 'policy' && e.data.accepted ? [e.text.split(' a turn. ')[1]] : []));
      expect(jokes.length).toBeGreaterThanOrEqual(5);
      expect(new Set(jokes).size).toBe(jokes.length);
      jokes.forEach(joke => expect(joke.length).toBeGreaterThan(20));
    });
    expect(clauseOf(COOPERATION, 'norway')).toBe(clauseOf(COOPERATION, 'norway'));
  });
});

describe('a save from before treaties had terms', () => {
  it('plays on to the end', () => {
    for (const faction of ['usa', 'eu'] as const) {
      const { session } = playMatch(faction, 33, 'competent', { untilTurn: 9 });
      const old = JSON.parse(JSON.stringify(session)) as GameSession;
      delete old.game.treatyTerms;
      delete old.game.treatiesEnded;
      delete old.game.linesUsed;
      delete old.game.rivalDealings;
      const kept = treatiesOf(old.game, faction);
      expect(kept.every(t => t.turnsLeft === null)).toBe(true);
      const run = playMatch(faction, 33, 'competent', { from: old });
      expect(run.session.game.outcome).toBeTruthy();
      expect(run.problems).toEqual([]);
    }
  }, 60_000);
});

describe('every match', () => {
  it('has a name for each term and never charges a rival more than it has', () => {
    for (let seed = 1; seed <= 6; seed++) {
      playMatch((['usa', 'russia', 'china', 'eu'] as const)[seed % 4], seed, 'competent', {
        onTurn: ({ game }) => {
          (game.treatyTerms ?? []).forEach(t => {
            if (t.endsTurn !== null) expect(t.endsTurn).toBeGreaterThanOrEqual(game.turn);
          });
          Object.values(game.factions).forEach(f => expect(f.resources.influencePoints).toBeGreaterThanOrEqual(0));
          const s = { game } as GameSession;
          treatiesOf(s.game, game.playerFaction).forEach(t => expect(t.turnsLeft === null || t.turnsLeft >= 1).toBe(true));
        },
      });
    }
  }, 60_000);

  it('giving notice on everything breaks nothing', () => {
    const s = signed();
    giveNotice(s.game, 'usa', 'norway', COOPERATION);
    expect(must(s, { type: 'end_turn' }).session.game.turn).toBe(3);
  });
});
