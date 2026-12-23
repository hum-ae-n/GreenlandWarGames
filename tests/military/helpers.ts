import { drainEvents } from '../../src/game/events';
import type { GameEvt } from '../../src/game/events';
import type { UnitType } from '../../src/game/military';
import { refreshActionPoints } from '../../src/game/rules';
import { createInitialGameState } from '../../src/game/state';
import type { FactionId, GameState, MilitaryUnitState } from '../../src/types/game';

/** A fresh match with the opening events cleared. */
export const newGame = (faction: FactionId = 'usa', seed = 1): GameState => {
  const state = createInitialGameState(faction, seed);
  drainEvents(state);
  return state;
};

/** The same match without any units, so a test places exactly what it needs. */
export const emptyGame = (faction: FactionId = 'usa', seed = 1): GameState => {
  const state = newGame(faction, seed);
  state.militaryUnits = [];
  return state;
};

let count = 0;
export const addUnit = (
  state: GameState, owner: FactionId, type: UnitType, location: string, extra: Partial<MilitaryUnitState> = {},
): MilitaryUnitState => {
  const unit: MilitaryUnitState = {
    id: `t${++count}`, type, owner, location, strength: 100, experience: 20, morale: 80, status: 'ready', ...extra,
  };
  state.militaryUnits.push(unit);
  return unit;
};

export const eventsOf = <K extends GameEvt['kind']>(state: GameState, kind: K): GameEvt<K>[] =>
  (state.eventQueue ?? []).filter((e): e is GameEvt<K> => e.kind === kind);

export const nextTurn = (state: GameState): void => {
  state.turn++;
  refreshActionPoints(state);
};
