// The ally a player may choose before a match. No rule of its own: it is the first treaty of the game, signed a day early.
import type { FactionId, GameState } from '../types/game';
import { TREATIES, TREATY_TENSION } from './actions';
import { nuclearHeat, readinessFor } from './drama';
import { trackOf } from './history';
import { MAJOR_FACTIONS } from './rules';
import { calculateVictoryPoints, updateTension } from './state';
import { signTreaty } from './treaties';

declare module '../types/game' {
  interface GameState {
    /** The power chosen as an ally before the match. Missing in matches without one, and in older saves. */
    ally?: FactionId;
  }
}

/** Signs the treaty that the player would get from "Propose treaty": the same paper, term, pay and drop in tension. Rolls no dice. Called once, by createSession. */
export const applyAlly = (state: GameState, ally: FactionId): void => {
  const me = state.playerFaction;
  if (ally === me || !MAJOR_FACTIONS.includes(ally)) return;
  state.ally = ally;
  signTreaty(state, me, ally, TREATIES[0]);
  updateTension(state, me, ally, TREATY_TENSION);
  // Turn 1 already shows both, so they have to know about the treaty.
  MAJOR_FACTIONS.forEach(id => { state.factions[id].victoryPoints = calculateVictoryPoints(state, id); });
  state.nuclearReadiness = readinessFor(nuclearHeat(state).heat);
  trackOf(state).lastReadiness = state.nuclearReadiness;
};
