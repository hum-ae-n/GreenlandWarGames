import type { LeaderId } from '../components/PixelArt';
import { getChiptuneEngine } from './ChiptuneEngine';
import type { Voice } from './ChiptuneEngine';

/** How someone sounds: no words, only pitch, colour and rhythm. */
interface Speaker {
  /** Middle of the voice, in hertz. */
  pitch: number;
  wave: OscillatorType;
  /** Length of one blip, in milliseconds. */
  length: number;
  /** Shortest time between two blips, in milliseconds. */
  pace: number;
  /** The melody of speech in semitones around the middle. A null is a breath. */
  tune: readonly (number | null)[];
  /** Semitones each blip slides while it sounds. */
  slide?: number;
}

/** No more than about twelve a second, whoever talks. */
const FASTEST_MS = 84;
/** After this much silence a sentence starts from the top. */
const NEW_LINE_MS = 700;

const SPEAKERS: Record<LeaderId, Speaker> = {
  trump: { pitch: 196, wave: 'sawtooth', length: 62, pace: 98, tune: [0, 2, 0, 5, null, 3, 0, -2, 4], slide: -2 },
  putin: { pitch: 110, wave: 'triangle', length: 88, pace: 148, tune: [0, 0, -1, 0, null, -2, 0] },
  xi: { pitch: 147, wave: 'sine', length: 96, pace: 136, tune: [0, 4, 2, 0, null, 5, 2] },
  kim: { pitch: 262, wave: 'square', length: 48, pace: 88, tune: [0, 5, 7, 5, 9, null, 7], slide: 3 },
  burnham: { pitch: 169, wave: 'triangle', length: 64, pace: 106, tune: [0, 2, -1, 0, 3, null, 0, -3] },
  macron: { pitch: 185, wave: 'triangle', length: 70, pace: 100, tune: [0, 2, 4, 7, null, 5, 4, 9], slide: 2 },
  merz: { pitch: 121, wave: 'triangle', length: 76, pace: 134, tune: [0, 0, 2, 0, null, -3, -3], slide: -1 },
  carney: { pitch: 156, wave: 'triangle', length: 60, pace: 108, tune: [0, 2, 3, 2, null, 0, -2] },
  nato_chief: { pitch: 208, wave: 'square', length: 50, pace: 92, tune: [0, 4, 0, 7, 4, null, 2] },
  eu_president: { pitch: 294, wave: 'triangle', length: 58, pace: 104, tune: [0, 2, 4, 5, 4, null, 2] },
  frederiksen: { pitch: 262, wave: 'triangle', length: 52, pace: 116, tune: [0, -2, 0, -3, null, 0], slide: -1 },
  store: { pitch: 139, wave: 'triangle', length: 72, pace: 120, tune: [0, 3, 5, 0, null, 3, 7], slide: 1 },
  stubb: { pitch: 175, wave: 'square', length: 46, pace: 86, tune: [0, 2, 0, 4, 2, 5, null] },
  modi: { pitch: 124, wave: 'sine', length: 92, pace: 128, tune: [0, 2, 5, 4, null, 2, 0], slide: 1 },
  erdogan: { pitch: 147, wave: 'sawtooth', length: 64, pace: 110, tune: [0, 1, 4, 5, null, 4, 1], slide: -1 },
  indigenous_elder: { pitch: 117, wave: 'sine', length: 110, pace: 158, tune: [0, 3, 0, -2, null, 5, 3] },
  nielsen: { pitch: 178, wave: 'sine', length: 68, pace: 118, tune: [0, 0, 3, null, 2, 0, -2] },
  lukashenko: { pitch: 104, wave: 'sawtooth', length: 70, pace: 102, tune: [0, 0, 3, 0, 5, null, -2] },
};

/** Loudness at the same peak differs a lot between waves. */
const LEVEL: Record<string, number> = { sine: 0.13, triangle: 0.11, square: 0.045, sawtooth: 0.05 };

const shift = (hertz: number, semitones: number): number => hertz * 2 ** (semitones / 12);

let last = -Infinity;
let step = 0;
let speaking: LeaderId | null = null;

/** One short blip in the leader's own voice. Call it while text appears, as often as you like. */
export const voiceBlip = (leaderId: LeaderId): void => {
  const speaker = SPEAKERS[leaderId];
  const now = Date.now();
  const gap = now - last;
  // A clock that was set back must not silence anyone.
  if (gap >= 0 && gap < Math.max(FASTEST_MS, speaking === leaderId ? speaker.pace : 0)) return;
  if (speaking !== leaderId || gap > NEW_LINE_MS || gap < 0) step = 0;
  speaking = leaderId;
  last = now;

  const semitones = speaker.tune[step++ % speaker.tune.length];
  if (semitones === null) return;
  const freq = shift(speaker.pitch, semitones);
  const voice: Voice = {
    at: 0, dur: speaker.length / 1000, vol: LEVEL[speaker.wave] ?? 0.1, freq, wave: speaker.wave,
    ...(speaker.slide ? { to: shift(freq, speaker.slide) } : {}),
  };
  getChiptuneEngine().playVoices([voice]);
};
