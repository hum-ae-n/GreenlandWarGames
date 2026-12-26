import type { Voice } from '../../audio/ChiptuneEngine';
import type { FactionId } from '../../types/game';
import { BEAT, lengthOf, shotsFor } from './timeline';

/** The same four-note call as the title theme, in the key and the sound of each power. */
const KEYS: Partial<Record<FactionId, { root: number; lead: OscillatorType; pulse: number }>> = {
  usa: { root: 73.42, lead: 'square', pulse: 1 },
  russia: { root: 65.41, lead: 'sawtooth', pulse: 0.5 },
  china: { root: 82.41, lead: 'sine', pulse: 1 },
  eu: { root: 69.3, lead: 'triangle', pulse: 0.5 },
};

const up = (root: number, steps: number): number => root * Math.pow(2, steps / 12);
const boom = (at: number, vol = 0.34): Voice[] => [
  { at, dur: 0.7, vol, freq: 95, to: 32, wave: 'sine' },
  { at, dur: 0.3, vol: vol * 0.5, freq: 260, wave: 'noise', filter: 'lowpass' },
];
/** Ice giving way: a sharp snap and the groan under it. */
const crack = (at: number): Voice[] => [
  { at, dur: 0.05, vol: 0.2, freq: 3800, wave: 'noise', filter: 'highpass' },
  { at: at + 0.05, dur: 0.12, vol: 0.13, freq: 1500, wave: 'noise', filter: 'bandpass' },
  { at, dur: 0.6, vol: 0.12, freq: 150, to: 55, wave: 'triangle' },
];

/** Music for the opening scene, written onto the same beats as its cuts. */
export const introCue = (faction: FactionId, length: 'full' | 'short'): Voice[] => {
  const { root, lead, pulse } = KEYS[faction] ?? KEYS.usa!;
  const voices: Voice[] = [];
  const note = (beat: number, step: number, beats: number, vol: number, wave: OscillatorType, ring = false): void => {
    voices.push({ at: beat * BEAT, dur: beats * BEAT, vol, freq: up(root, step), wave, ring });
  };
  const chord = (beat: number, steps: number[], beats: number, vol: number): void =>
    steps.forEach(step => note(beat, step, beats, vol, 'triangle'));

  for (const shot of shotsFor(faction, length)) {
    const from = shot.from / BEAT;
    const beats = (shot.to - shot.from) / BEAT;
    if (shot.kind === 'flight') {
      note(from, 0, beats, 0.2, 'sine');
      note(from, 7, beats, 0.09, 'triangle');
      for (const at of [0, 1.9]) voices.push({ at: (from + at) * BEAT, dur: 1.6, vol: 0.14, freq: 240, to: 1400, wave: 'noise' });
      // The call, far away
      [[0, 24], [1, 31], [2, 29], [3, 27]].forEach(([at, step]) => {
        note(from + at, step, 1.8, 0.12, 'sine', true);
        note(from + at + 0.5, step, 1.2, 0.04, 'sine', true);
      });
      [1.5, 2.5, 3.25].forEach(at => voices.push(...crack((from + at) * BEAT)));
    } else if (shot.kind === 'stakes') {
      const slow = beats / 4;
      voices.push(...boom(from * BEAT, 0.28));
      chord(from, [12, 15, 19], beats * 0.5, 0.07);
      chord(from + beats * 0.5, [8, 12, 15], beats * 0.5, 0.07);
      note(from, 0, beats * 0.5, 0.18, 'triangle');
      note(from + beats * 0.5, -4, beats * 0.5, 0.18, 'triangle');
      [[0, 24, 0.9], [1, 31, 0.9], [2, 29, 0.5], [2.5, 27, 1.4]].forEach(([at, step, long]) => {
        note(from + at * slow, step, long * slow, lead === 'sine' ? 0.15 : 0.09, lead);
        note(from + at * slow, step - 12, long * slow, 0.07, 'triangle');
      });
      for (let at = 1; at < beats; at += pulse) {
        voices.push({ at: (from + at) * BEAT, dur: 0.07, vol: 0.09, freq: 2400, wave: 'noise', filter: 'bandpass' });
      }
    } else {
      // Somebody was here first. Two bars that stand still, and then the door opens on the last chord.
      voices.push(...boom(from * BEAT));
      chord(from, [14, 17, 21], 1.2, 0.09);
      note(from, 2, 2.6, 0.17, 'sawtooth');
      for (let i = 0; i < 6; i++) note(from + i * 0.5, 26 + [0, 3, 7, 3, 0, -1][i], 0.45, 0.05, 'square');
      voices.push({ at: (from + 2) * BEAT, dur: 0.05, vol: 0.09, freq: 2600, wave: 'noise', filter: 'bandpass' });
      const land = from + beats - 1;
      voices.push(...boom(land * BEAT, 0.3));
      chord(land, [0, 12, 19, 24, 28], 1.4, 0.07);
      note(land, 36, 1.4, 0.08, 'sine', true);
    }
  }
  return voices.filter(voice => voice.at < lengthOf(shotsFor(faction, length)));
};
