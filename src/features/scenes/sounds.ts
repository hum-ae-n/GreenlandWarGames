// The noises and the few notes from which the scenes are put together.
import type { Voice } from '../../audio/ChiptuneEngine';

export const tone = (at: number, freq: number, dur: number, vol = 0.1, wave: Voice['wave'] = 'triangle', to?: number): Voice =>
  ({ at, dur, vol, freq, wave, ...(to ? { to } : {}) });
export const bell = (at: number, freq: number, dur: number, vol = 0.1): Voice => ({ at, dur, vol, freq, wave: 'sine', ring: true });
export const hiss = (at: number, dur: number, vol: number, freq: number, filter: BiquadFilterType = 'bandpass'): Voice =>
  ({ at, dur, vol, freq, wave: 'noise', filter });
export const gust = (at: number, dur: number, vol: number, from = 260, to = 900): Voice => ({ at, dur, vol, freq: from, to, wave: 'noise' });

/** Something heavy lands. */
export const thud = (at: number, vol = 0.3): Voice[] => [tone(at, 95, 0.55, vol, 'sine', 34), hiss(at, 0.16, vol * 0.6, 300, 'lowpass')];
/** A ship's horn. */
export const horn = (at: number, dur = 0.9, vol = 0.09, root = 98): Voice[] => [tone(at, root, dur, vol, 'sawtooth'), tone(at, root * 1.5, dur, vol * 0.7, 'sawtooth')];
/** Ice giving way. */
export const crack = (at: number, vol = 0.16): Voice[] => [
  hiss(at, 0.05, vol, 3600, 'highpass'), hiss(at + 0.05, 0.12, vol * 0.7, 1500), tone(at, 150, 0.6, vol * 0.7, 'triangle', 55),
];
/** One ring of an old telephone. */
export const ring = (at: number, vol = 0.07): Voice[] =>
  Array.from({ length: 8 }, (_, i) => tone(at + i * 0.08, i % 2 ? 1318.5 : 1046.5, 0.075, vol));
/** Claps, thinning out. */
export const claps = (at: number, count: number, vol = 0.07): Voice[] =>
  Array.from({ length: count }, (_, i) => hiss(at + i * 0.11 + ((i * 7) % 5) * 0.012, 0.035, vol * (1 - i / (count * 1.4)), 1500 + ((i * 531) % 1300)));

/** Notes in semitones over a root, as [second, step, length]. */
export const tune = (root: number, notes: readonly (readonly [number, number, number])[], vol: number, wave: Voice['wave']): Voice[] =>
  notes.map(([at, step, dur]) => tone(at, root * 2 ** (step / 12), dur, vol, wave));
export const chord = (at: number, root: number, steps: readonly number[], dur: number, vol = 0.055): Voice[] =>
  steps.map((step, i) => tone(at, root * 2 ** (step / 12), dur, i === 0 ? vol * 2 : vol));
