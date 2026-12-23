import type { FactionId, GameState, TensionLevel } from '../types/game';
import { getChiptuneEngine } from '../audio/ChiptuneEngine';

const ORDER: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

/** Sound is decoration: nothing here may ever stop the game. */
const safely = (run: () => void): void => {
  try {
    run();
  } catch (error) {
    console.warn('Audio unavailable:', error);
  }
};

export const worstTension = (game: GameState): TensionLevel =>
  game.relations
    .filter(r => r.factions.includes(game.playerFaction))
    .reduce<TensionLevel>(
      (worst, r) => (ORDER.indexOf(r.tensionLevel) > ORDER.indexOf(worst) ? r.tensionLevel : worst),
      'cooperation',
    );

/** Music starts by itself once the browser allows sound, unless the player has muted it. */
export const menuMusic = (): void =>
  safely(() => {
    const engine = getChiptuneEngine();
    engine.setMood('menu');
    engine.start();
  });

export const matchMusic = (faction: FactionId): void => safely(() => getChiptuneEngine().setFaction(faction));

export const followTension = (game: GameState): void =>
  safely(() => {
    const worst = worstTension(game);
    getChiptuneEngine().setMood(
      worst === 'conflict' ? 'combat' : worst === 'crisis' ? 'crisis' : worst === 'confrontation' ? 'tense' : 'peaceful',
    );
  });
