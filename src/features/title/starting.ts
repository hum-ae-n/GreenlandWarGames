import { FACTIONS, PLAYABLE_FACTIONS } from '../../data/factions';
import { applyDifficulty } from '../../game/difficulty';
import type { DifficultyId } from '../../game/difficulty';
import type { FactionId, GameState, Resources } from '../../types/game';

/** What a power really starts with at a level, worked out by the rule that hands it out. */
export const startingResources = (faction: FactionId, difficulty: DifficultyId): Resources => {
  const factions = Object.fromEntries(
    PLAYABLE_FACTIONS.map(id => [id, { ...FACTIONS[id], resources: { ...FACTIONS[id].resources } }]),
  );
  const state = { playerFaction: faction, factions } as unknown as GameState;
  applyDifficulty(state, difficulty);
  return state.factions[faction].resources;
};
