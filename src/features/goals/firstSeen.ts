// What is new to the player among the goals, and where a press on one of them leads.
// A warning is told in full on the first turn it was shown, and is one line after that.
import { AMBITIONS } from '../../game/ambitions';
import type { GameEvt } from '../../game/events';
import type { GoalTask, TrayGoal } from '../../game/goals';
import type { NextStep, StepOrder } from '../../game/nextStep';
import type { GameState } from '../../types/game';

let match = '';
const turns = new Map<string, number>();

/** The turn on which the nuclear alert came to where it is now, as the player saw it. Read from the log, so it survives a reload. */
const alertSince = ({ log, nuclearReadiness }: GameState): number | null => {
  const last = [...(log ?? [])].reverse().find((e): e is GameEvt<'nuclear'> => e.kind === 'nuclear');
  return last && last.data.to === nuclearReadiness ? last.turn + 1 : null;
};

/** True on the first turn of a warning, and again whenever what it is about has changed. */
export const isNewWarning = (game: GameState, { task, mark }: TrayGoal): boolean => {
  if (task.kind !== 'survive' || !mark) return false;
  const id = `${game.playerFaction}:${game.rng?.seed ?? 0}`;
  if (id !== match) {
    match = id;
    turns.clear();
  }
  // An older save or another try at the same match: what was seen later has not been seen yet.
  const known = turns.get(mark);
  if (known === undefined || known > game.turn) {
    // Another rival at the same level is news of its own, but only after the first look.
    const since = task.threat === 'nuclear_apocalypse' && turns.size === 0 ? alertSince(game) : null;
    turns.set(mark, Math.min(game.turn, since ?? game.turn));
  }
  return turns.get(mark) === game.turn;
};

/** The choice of an ambition is open. It holds on every turn until the choice is made, because nobody has made it by not looking. */
export const isNewChoice = (turn: number, { span, place }: TrayGoal): boolean =>
  span === 'match' && place === 'ambition' && turn >= AMBITIONS.fromTurn;

/** A panel or a section in which a goal is carried out. */
export type GoalPlace = 'actions' | 'tech' | 'economy' | 'ambition';

const PLACES: Partial<Record<GoalTask['kind'], GoalPlace>> = {
  offer: 'actions', fund: 'actions', finish: 'actions', treaty: 'actions', treaties: 'actions', calm: 'actions', port: 'actions',
  research: 'tech', learn: 'tech', deal: 'economy',
};

export type GoalTarget =
  | { open: 'place'; place: GoalPlace }
  | { open: 'race' }
  | { open: 'zone'; zoneId: string };

/**
 * One press on a goal. Where it is carried out comes first, also for the goal of the match: "choose what you want to win by" opens
 * the choice. The goal of the match without a place of its own shows the race. `places` is false where nothing can open a panel.
 */
export const targetOf = ({ span, task, place, zoneId }: TrayGoal, places = true): GoalTarget | null => {
  const at = places ? place ?? PLACES[task.kind] : undefined;
  if (at) return { open: 'place', place: at };
  if (span === 'match') return { open: 'race' };
  return zoneId ? { open: 'zone', zoneId } : null;
};

const HINTS: Record<GoalPlace, string> = {
  actions: 'Open the place where you do it', tech: 'Open the place where you do it', economy: 'Open the place where you do it',
  ambition: 'Choose your ambition',
};

/** The tooltip of a goal that can be pressed. */
export const hintOf = (target: GoalTarget): string =>
  (target.open === 'place' ? HINTS[target.place] : target.open === 'race' ? 'See the race' : 'Show it on the map');

// The two words of the next step that a closed strip needs. The rest is in stepWords.ts and comes later.

/** "5 of 7", in the unit of the goal. */
export const progressOf = ({ goal, title, have, need }: NextStep): string =>
  (goal === 'military' ? `${have}% there` : `${have} of ${need}${goal === 'points' && title.startsWith('Stay') ? ' turns' : ''}`);

/** "Next turn", "On turn 12", or simply not now. */
export const whenOf = ({ reason = '' }: StepOrder): string => /^(Next turn|On turn \d+)(?=:)/.exec(reason)?.[0] ?? 'Not now';
