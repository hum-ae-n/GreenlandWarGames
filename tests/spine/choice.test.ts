import { describe, expect, it, vi } from 'vitest';
import { FakeStorage } from '../feedback/fakes';
import { choiceIsOpen, CHOICE_TITLE } from '../../src/features/goals/Choice';
import { wordsIn } from '../../src/features/feedback/punch';
import { isNewChoice } from '../../src/features/goals/firstSeen';
import { AMBITIONS, ambitionChoices, mayChoose } from '../../src/game/ambitions';
import { runCommand } from '../../src/game/commands';
import { lostGoalNews, trayGoals, updateGoals } from '../../src/game/goals';
import { nextStepOf } from '../../src/game/nextStep';
import type { NextStep } from '../../src/game/nextStep';
import { progressTo, endName, MAJOR_POWERS } from '../../src/game/victory';
import type { GameSession } from '../../src/game/session';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 400_000 });
vi.stubGlobal('localStorage', new FakeStorage());
const { REMARKS, remarkFor } = await import('../../src/features/goals/stepWords');

/** Whole matches of a player who gives orders and never says what for. */
const undecided = (faction: (typeof MAJOR_POWERS)[number], look: (session: GameSession) => void): void => {
  for (const seed of [3, 4]) playMatch(faction, seed, seed % 2 ? 'claimer' : 'passive', { onTurn: look });
};

describe('the choice of a goal', () => {
  it.each(MAJOR_POWERS)('is offered to %s on every turn until it is made or nothing is left to choose', faction => {
    let turns = 0;
    let late = 0;
    undecided(faction, session => {
      const { game } = session;
      if (game.turn < AMBITIONS.fromTurn) return expect(choiceIsOpen(session)).toBe(false);
      expect(choiceIsOpen(session)).toBe(mayChoose(session));
      expect(choiceIsOpen(session), `turn ${game.turn}`).toBe(!game.ambitions?.[faction] && ambitionChoices(session).length > 0);
      if (!choiceIsOpen(session)) return;
      turns++;
      if (game.turn >= 14) late++;
      const goal = trayGoals(session)[2];
      // Only a clock of the player's own goes before the question in the list of goals. The row of the choice stands beside it.
      if (goal.id === 'match:choose') expect(isNewChoice(game.turn, goal)).toBe(true);
      else expect(goal.title).toMatch(/^Hold on/);
      const made = runCommand(session, { type: 'declare_ambition', ambition: ambitionChoices(session)[0].id });
      expect(made.ok).toBe(true);
      expect(choiceIsOpen(made.session)).toBe(false);
    });
    expect(turns).toBeGreaterThan(8);
    expect(late).toBeGreaterThan(0);
  });

  it('is asked in few words', () => expect(wordsIn(CHOICE_TITLE)).toBeLessThanOrEqual(8));
});

describe('a declared goal that is lost', () => {
  it('is called lost by its name, once, and is never confused with what is left', () => {
    let lost = 0;
    for (const faction of MAJOR_POWERS) for (const seed of [5, 6]) {
      let told = 0;
      playMatch(faction, seed, 'passive', {
        onTurn: session => {
          const { game } = session;
          if (game.turn < AMBITIONS.fromTurn + 1 || game.outcome) return;
          // Declared on the first evening, and then nobody lifts a finger.
          const id = 'hegemonic';
          game.ambitions = { ...game.ambitions, [faction]: { id, declaredTurn: 7, stepsDone: 0 } };
          const news = lostGoalNews(game);
          if (!news) return;
          told++;
          expect(news.title).toBe(`${endName(id)} is out of reach`);
          expect(wordsIn(news.text)).toBeLessThanOrEqual(15);
          expect(progressTo(session, faction, id).reachable).toBe(false);
          const step = nextStepOf({ ...session });
          if (step && step.goal !== id) expect(step).toMatchObject({ declared: false, instead: true, lost: { title: news.title } });
        },
      });
      expect(told, `${faction} ${seed}`).toBeLessThanOrEqual(1);
      lost += told;
    }
    expect(lost).toBeGreaterThan(2);
  });

  it('is written down when the turn ends, for the turn that follows', () => {
    const { session } = playMatch('eu', 8, 'passive', { untilTurn: 19 });
    if (session.game.outcome) return;
    session.game.ambitions = { eu: { id: 'hegemonic', declaredTurn: 7, stepsDone: 0 } };
    delete session.game.lostGoal;
    updateGoals(session);
    expect(session.game.lostGoal).toEqual({ id: 'hegemonic', turn: session.game.turn + 1 });
    expect(lostGoalNews(session.game)).toBeNull();
  });
});

describe('the remarks of the line', () => {
  const step = (kind: string | null): Pick<NextStep, 'state' | 'order'> => (kind
    ? { state: 'order', order: { label: '', gain: '', ok: true, command: { type: kind, zoneId: 'svalbard' } as never } } : { state: 'given', order: null });

  it('never come twice in a match, stay for the whole turn, and stop when all have been told', () => {
    const { session } = playMatch('usa', 21, 'passive', { untilTurn: 2 });
    for (const kind of ['campaign', null]) {
      const pool = REMARKS[kind ? 'campaign' : 'given'];
      const said = Array.from({ length: 14 }, (_, i) => {
        const at = { ...session, game: { ...session.game, turn: i + 7 } };
        const line = remarkFor(at, step(kind));
        expect(remarkFor(at, step(kind))).toBe(line);
        return line;
      });
      const spoken = said.filter(Boolean);
      expect(new Set(spoken).size).toBe(spoken.length);
      expect(spoken.length).toBe(Math.min(14, pool.length));
      // Silence comes after the last of them, never before.
      expect(said.indexOf('')).toBe(pool.length < 14 ? pool.length : -1);
    }
  });

  it('never put the same tail on two orders in one match', () => {
    for (const faction of MAJOR_POWERS) {
      const tails: string[] = [];
      playMatch(faction, 14, 'competent', { onTurn: session => {
        for (const command of [ambitionChoices(session)[0]].flatMap(c => (c ? [{ type: 'declare_ambition' as const, ambition: c.id }] : []))) session = runCommand(session, command).session;
        const order = nextStepOf(session)?.order;
        if (!order?.ok || !order.command) return;
        const note = nextStepOf(runCommand(session, order.command).session)?.note;
        const tail = note && /, and ([^,]+(?:, [^,]+)?)\.$/.exec(note)?.[1];
        if (tail) tails.push(tail);
      } });
      expect(new Set(tails).size).toBe(tails.length);
    }
  });
});
