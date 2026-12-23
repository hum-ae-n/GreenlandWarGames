import { getChiptuneEngine } from '../../audio/ChiptuneEngine';
import type { Voice } from '../../audio/ChiptuneEngine';
import type { Shot } from './battlePlan';

/** The noise of a battle scene, played shot by shot. The result has a sound of its own. */

const noise = (at: number, dur: number, vol: number, freq: number): Voice => ({ at, dur, vol, freq, wave: 'noise', filter: 'lowpass' });
const tone = (at: number, dur: number, vol: number, freq: number, to: number, wave: OscillatorType = 'triangle'): Voice =>
  ({ at, dur, vol, freq, to, wave });

const FIRE: Record<Shot['kind'], Voice[]> = {
  shell: [noise(0, 0.07, 0.12, 1500), tone(0, 0.08, 0.1, 210, 70, 'square')],
  missile: [{ ...noise(0, 0.34, 0.09, 2600), filter: 'bandpass' }, tone(0, 0.3, 0.04, 300, 900)],
  bomb: [tone(0, 0.3, 0.05, 1300, 420)],
  torpedo: [noise(0, 0.22, 0.09, 700)],
};
const HIT: Voice[] = [noise(0, 0.22, 0.17, 900), tone(0, 0.2, 0.17, 130, 42)];
const HEAVY: Voice[] = [noise(0, 0.5, 0.26, 620), tone(0, 0.42, 0.28, 95, 28), noise(0.1, 0.34, 0.1, 1800)];
const SURPRISE: Voice[] = [tone(0, 0.1, 0.13, 392, 392, 'square'), tone(0.1, 0.1, 0.13, 523, 523, 'square'), tone(0.2, 0.3, 0.13, 784, 784, 'square')];

const play = (voices: Voice[], scale = 1): void => {
  getChiptuneEngine().playVoices(voices, scale);
};

export const playFire = (shot: Shot): void => play(FIRE[shot.kind], 0.8);
export const playHit = (shot: Shot): void => (shot.to ? play(shot.big ? HEAVY : HIT) : undefined);
export const playTwist = (): void => play(SURPRISE);
