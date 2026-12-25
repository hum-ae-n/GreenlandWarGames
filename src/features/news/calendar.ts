import { startYearOf } from '../../game/calendar';
import { createInitialGameState } from '../../game/state';
import type { GameState, Season } from '../../types/game';

export interface TurnDate {
  season: Season;
  year: number;
}

/** Season and year of any turn, counted from where the match is now. The year changes with each summer. */
export const dateOf = (game: GameState, turn: number): TurnDate => {
  let { season, year } = game;
  for (let t = game.turn; t > turn; t--) {
    if (season === 'summer') year--;
    season = season === 'summer' ? 'winter' : 'summer';
  }
  for (let t = game.turn; t < turn; t++) {
    season = season === 'summer' ? 'winter' : 'summer';
    if (season === 'summer') year++;
  }
  return { season, year };
};

export const dateText = ({ season, year }: TurnDate): string =>
  `${season === 'summer' ? 'Summer' : 'Winter'} ${year}`;

/** The last turn that has been resolved, or 0 before the first End Turn. When a match ends the turn stops counting. */
export const lastFinishedTurn = (game: GameState): number =>
  game.turnHistory?.[game.turnHistory.length - 1]?.turn ?? (game.outcome ? game.turn : game.turn - 1);

/** The match as it was before anyone moved, in its own year. The seed gives back the same start every time. */
export const openingState = (game: GameState): GameState =>
  ({ ...createInitialGameState(game.playerFaction, game.rng?.seed ?? 1), year: startYearOf(game) });
