import type { FactionId, GameState, TensionLevel } from '../types/game';
import { getChiptuneEngine } from '../audio/ChiptuneEngine';
import type { Intensity, Voice } from '../audio/ChiptuneEngine';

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
    engine.setIntensity(0);
    engine.setMood('menu');
    engine.start();
  });

export const matchMusic = (faction: FactionId): void => safely(() => getChiptuneEngine().setFaction(faction));

/** The piece under the opening scene. The match's own song is set at once and comes in when the piece ends. */
export const introMusic = (faction: FactionId, voices: readonly Voice[], seconds: number): void =>
  safely(() => {
    const engine = getChiptuneEngine();
    engine.setFaction(faction);
    engine.setMood('peaceful');
    engine.playCue(voices, seconds);
  });

export const endIntroMusic = (fade: number): void => safely(() => getChiptuneEngine().stopCue(fade));

/** What a scene sounds like: a few bars at the music volume, and the noises of the picture at the effects volume. */
export interface SceneSound {
  music: readonly Voice[];
  noises: readonly Voice[];
}

/**
 * Plays a scene in the middle of a match. The match song waits and carries on from the bar it had reached.
 * Returns what ends the sound: quickly when the scene was skipped, and softly when it ran out.
 */
export const sceneSound = ({ music, noises }: SceneSound, seconds: number): ((ran: boolean) => void) => {
  let stop: (fade?: number) => void = () => undefined;
  safely(() => {
    const engine = getChiptuneEngine();
    // Nobody should be given music who has stopped it.
    if (engine.isActive()) engine.playCue(music, seconds, true);
    stop = engine.playScene(noises);
  });
  return ran => safely(() => {
    stop(ran ? 0.5 : 0.12);
    getChiptuneEngine().stopCue(ran ? 0.8 : 0.2);
  });
};

/** Long enough for any player to have left. The next song starts when they do. */
const UNTIL_THEY_LEAVE = 3600;

/**
 * The piece under an ending. The song of victory or defeat follows it, or nothing at all until the player leaves.
 * Without voices the song, or the silence, begins at once.
 */
export const endingMusic = (result: 'victory' | 'defeat', voices: readonly Voice[], seconds: number, thenSilence: boolean): void =>
  safely(() => {
    const engine = getChiptuneEngine();
    engine.setMood(result);
    engine.playCue(voices, thenSilence ? UNTIL_THEY_LEAVE : seconds);
  });

/** The scene was skipped: its music gives way to the song, or to silence. */
export const skipEndingMusic = (thenSilence: boolean): void =>
  safely(() => {
    const engine = getChiptuneEngine();
    if (thenSilence) engine.playCue([], UNTIL_THEY_LEAVE);
    else engine.restart(0.8);
  });

/** Leaves the ending. Whatever comes next has set its mood already and starts from its beginning. */
export const leaveEndingMusic = (): void => safely(() => getChiptuneEngine().restart(0.8));

/** The result lands on the page. */
export const stampSound = (won: boolean): void =>
  safely(() => {
    getChiptuneEngine().playVoices([
      { at: 0, dur: 0.35, vol: 0.3, freq: won ? 130 : 98, to: 40, wave: 'sine' },
      { at: 0, dur: 0.07, vol: 0.16, freq: 1100, wave: 'noise', filter: 'bandpass' },
      { at: 0.05, dur: 0.16, vol: 0.08, freq: 320, wave: 'noise', filter: 'lowpass' },
    ]);
  });

/**
 * The match song follows the game: its mood and tempo from the worst tension, and its layers of strength from `level`.
 * The caller works the level out with audio/intensity.ts, which reads the rules, and this file is part of the title.
 */
export const followTension = (game: GameState, level: Intensity): void =>
  safely(() => {
    const worst = worstTension(game);
    const engine = getChiptuneEngine();
    engine.setMood(
      worst === 'conflict' ? 'combat' : worst === 'crisis' ? 'crisis' : worst === 'confrontation' ? 'tense' : 'peaceful',
    );
    engine.setIntensity(level);
  });
