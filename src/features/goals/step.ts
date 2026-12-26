// The way to the line to win by. Nobody needs it on the first turn, so it is fetched well ahead of the turn on which it begins.
import { useEffect } from 'react';
import type { NextStep } from '../../game/nextStep';
import type { GameSession } from '../../game/session';
import { late, useLate } from '../news/late';

/** The turn on which it is fetched. A scenario, or a match that is opened later than this, fetches it at once. */
export const STEP_AHEAD = 5;

export const stepKit = late(() => import('./kit'));

export type StepKit = NonNullable<ReturnType<typeof stepKit.get>>;

/** The next step, and the parts that show it. Both null until the file is here. Everybody who asks gets the same answer in the same moment. */
export const useStep = (session: GameSession): { kit: StepKit | null; step: NextStep | null } => {
  const kit = useLate(stepKit);
  const { turn, scenario } = session.game;
  useEffect(() => {
    // After a failure the next turn tries again.
    if (turn >= STEP_AHEAD || scenario) void stepKit.load();
  }, [turn, scenario]);
  return { kit, step: kit?.nextStepOf(session) ?? null };
};
