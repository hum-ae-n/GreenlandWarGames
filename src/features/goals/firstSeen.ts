// Remembers on which turn a warning was first shown, so that it is told in full once and is one line after that.
import type { GameEvt } from '../../game/events';
import type { TrayGoal } from '../../game/goals';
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
