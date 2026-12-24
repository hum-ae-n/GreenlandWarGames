// How strong the match music is. Kept apart from app/music.ts so that the title page does not load the game's rules.
import type { GameState } from '../types/game';
import { worstTension } from '../app/music';
import { actOf } from '../game/acts';
import { RULES } from '../game/rules';
import type { Intensity } from './ChiptuneEngine';

/** The last turns of a match, which have a sound of their own. */
const FINAL_TURNS = 3;

/**
 * How many layers the match music carries: one more with each act, one more when a rival is at crisis or the forces
 * stand at DEFCON 3 or worse. The top layer is kept for the last three turns.
 */
export const intensityOf = (game: GameState): Intensity => {
  if (game.outcome) return 0;
  if (game.turn > RULES.maxTurns - FINAL_TURNS) return 3;
  const worst = worstTension(game);
  const hot = worst === 'crisis' || worst === 'conflict' || ['defcon3', 'defcon2', 'defcon1'].includes(game.nuclearReadiness);
  return Math.min(2, actOf(game.turn) - 1 + (hot ? 1 : 0)) as Intensity;
};
