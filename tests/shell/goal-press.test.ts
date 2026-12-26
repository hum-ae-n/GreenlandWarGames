import { describe, expect, it } from 'vitest';
import { hintOf, isNewChoice, targetOf } from '../../src/features/goals/firstSeen';
import { AMBITIONS } from '../../src/game/ambitions';
import { trayGoals } from '../../src/game/goals';
import type { TrayGoal } from '../../src/game/goals';
import { createSession } from '../../src/game/session';
import { MAJOR_POWERS } from '../../src/game/victory';

/** The goal of the match on the first evening of the choice. */
const choiceFor = (faction: (typeof MAJOR_POWERS)[number]): TrayGoal => {
  const session = createSession(faction, 7);
  return trayGoals({ ...session, game: { ...session.game, turn: AMBITIONS.fromTurn } })[2];
};

describe('one press on a goal', () => {
  it.each([...MAJOR_POWERS])('takes %s from "choose what you want to win by" to the choice itself', faction => {
    const goal = choiceFor(faction);
    expect(goal).toMatchObject({ span: 'match', place: 'ambition' });
    const target = targetOf(goal);
    expect(target).toEqual({ open: 'place', place: 'ambition' });
    expect(hintOf(target!)).toBe('Choose your ambition');
  });

  it('shows the race for a goal of the match that has no place of its own', () => {
    const goal: TrayGoal = { ...choiceFor('usa'), place: undefined };
    expect(targetOf(goal)).toEqual({ open: 'race' });
    expect(hintOf({ open: 'race' })).toBe('See the race');
  });

  it('falls back to the race where nothing can open a panel', () => {
    expect(targetOf(choiceFor('eu'), false)).toEqual({ open: 'race' });
  });

  it('keeps the choice in front on every turn from the one on which it opens', () => {
    const goal = choiceFor('russia');
    expect(isNewChoice(AMBITIONS.fromTurn, goal)).toBe(true);
    expect(isNewChoice(AMBITIONS.fromTurn - 1, goal)).toBe(false);
    expect(isNewChoice(AMBITIONS.fromTurn + 6, goal)).toBe(true);
    expect(isNewChoice(AMBITIONS.fromTurn, { ...goal, place: undefined })).toBe(false);
  });
});
