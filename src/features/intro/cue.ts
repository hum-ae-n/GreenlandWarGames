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
      for (const at of [0, 3, 5.5]) voices.push({ at: (from + at) * BEAT, dur: 1.9, vol: 0.13, freq: 240, to: 1400, wave: 'noise' });
      // The call, far away
      [[1, 24], [2.5, 31], [4, 29], [5, 27], [6, 24]].forEach(([at, step]) => {
        note(from + at, step, 2.4, 0.12, 'sine', true);
        note(from + at + 0.75, step, 1.6, 0.04, 'sine', true);
      });
      [3, 5, 6.5].forEach(at => voices.push(...crack((from + at) * BEAT)));
    } else if (shot.kind === 'rival') {
      // Each rival stands a step higher than the one before.
      const lift = ((from - 8) / 3) * 2;
      voices.push(...boom(from * BEAT));
      chord(from, [12 + lift, 15 + lift, 19 + lift], 1.2, 0.09);
      note(from, lift, 2.6, 0.17, 'sawtooth');
      for (let i = 0; i < 6; i++) note(from + i * 0.5, 24 + lift + [0, 3, 7, 3, 0, -1][i], 0.45, 0.05, 'square');
      voices.push({ at: (from + 2) * BEAT, dur: 0.05, vol: 0.09, freq: 2600, wave: 'noise', filter: 'bandpass' });
    } else if (shot.kind === 'stakes') {
      const slow = beats / 7;
      voices.push(...boom(from * BEAT, 0.28));
      chord(from, [12, 15, 19], beats * 0.55, 0.07);
      chord(from + beats * 0.55, [8, 12, 15], beats * 0.45, 0.07);
      note(from, 0, beats * 0.55, 0.18, 'triangle');
      note(from + beats * 0.55, -4, beats * 0.45, 0.18, 'triangle');
      [[0, 24, 1.4], [1.5, 31, 1.4], [3, 29, 0.9], [4, 27, 1.8], [6, 29, 0.9]].forEach(([at, step, long]) => {
        note(from + at * slow, step, long * slow, lead === 'sine' ? 0.15 : 0.09, lead);
        note(from + at * slow, step - 12, long * slow, 0.07, 'triangle');
      });
      for (let at = 1; at < beats; at += pulse * 2) {
        voices.push({ at: (from + at) * BEAT, dur: 0.07, vol: 0.09, freq: 2400, wave: 'noise', filter: 'bandpass' });
      }
    } else {
      // Climbing away, then the last chord as the map opens
      const land = from + beats - 2;
      voices.push({ at: from * BEAT, dur: 1.9, vol: 0.16, freq: 300, to: 2600, wave: 'noise' });
      const run = [12, 15, 19, 24, 27, 31];
      run.forEach((step, i) => note(from + (i * (land - from)) / run.length, step, 0.6, 0.08, 'square'));
      voices.push(...boom(land * BEAT, 0.36));
      chord(land, [0, 12, 19, 24, 28], 2.4, 0.08);
      note(land, 36, 2.4, 0.08, 'sine', true);
    }
  }
  return voices.filter(voice => voice.at < lengthOf(shotsFor(faction, length)));
};
