import type { Voice } from '../../audio/ChiptuneEngine';
import { PLANS, beatAfterCuts, shotsOf } from './timeline';
import type { EndType } from '../../game/events';
import type { Reading } from './types';

type Note = readonly [beat: number, step: number, beats: number];
type Chord = readonly [beat: number, beats: number, ...steps: number[]];

/** One written piece. Steps are semitones above the root. The scene is shorter than the piece: timeline.ts says which beats are cut. */
interface Piece {
  root: number;
  lead: OscillatorType;
  /** Loudness of the lead. A sine needs more than a square. */
  vol: number;
  tune: readonly Note[];
  chords: readonly Chord[];
  /** A drum on these beats. */
  drums?: readonly number[];
  /** A second, quieter voice an interval below the tune. */
  under?: number;
  /** Struck notes that die away. */
  ring?: boolean;
}

const every = (from: number, to: number, gap: number): number[] => {
  const beats: number[] = [];
  for (let b = from; b < to; b += gap) beats.push(b);
  return beats;
};

type Won = Exclude<EndType, 'nuclear_apocalypse' | 'regime_collapse' | 'total_defeat' | 'climate_catastrophe'>;

const PIECES: Record<Won, { mine: Piece; theirs: Piece }> = {
  // A broad march in three phrases. The rival's is the same walk, away from us, in minor.
  hegemonic: {
    mine: {
      root: 73.42, lead: 'square', vol: 0.075, under: -5,
      tune: [[0, 24, 1.5], [1.5, 28, 0.5], [2, 31, 2], [4, 29, 1], [5, 28, 1], [6, 31, 2], [8, 33, 1], [9, 31, 1], [10, 28, 1.5], [11.5, 29, 0.5], [12, 31, 1.5], [13.5, 33, 0.5], [14, 35, 1], [15, 36, 3]],
      chords: [[0, 4, 12, 16, 19], [4, 2, 17, 21, 24], [6, 3, 12, 19, 24], [9, 3, 9, 16, 21], [12, 2, 17, 21, 24], [14, 1, 19, 23, 26], [15, 3, 12, 16, 24]],
      drums: [...every(0, 6, 2), ...every(6, 15, 1), 15],
    },
    theirs: {
      root: 65.41, lead: 'triangle', vol: 0.12,
      tune: [[2, 24, 2], [4, 22, 2], [6, 19, 3], [10, 20, 1], [11, 19, 1], [12, 15, 3], [15, 12, 3]],
      chords: [[0, 6, 12, 15, 19], [6, 5, 8, 15, 20], [11, 4, 5, 12, 17], [15, 3, 0, 12, 15]],
      drums: every(0, 18, 3),
    },
  },
  // Cranes in eighths: machinery that swings. For the rival it is heard from across the water.
  economic: {
    mine: {
      root: 82.41, lead: 'square', vol: 0.06, under: -12,
      tune: [[0, 19, 0.5], [0.5, 24, 0.5], [1.5, 26, 0.5], [2, 28, 1.5], [4, 26, 0.5], [4.5, 28, 0.5], [5, 31, 1], [6, 28, 1], [7, 26, 0.5], [7.5, 24, 1.5], [10, 21, 0.5], [10.5, 24, 0.5], [11.5, 26, 0.5], [12, 28, 1], [13, 31, 1], [14, 33, 1.5], [15.5, 31, 0.5], [16, 28, 1], [17, 26, 1], [18, 24, 0.5], [18.5, 28, 0.5], [19, 31, 0.5], [19.5, 36, 2.5]],
      chords: [[0, 4, 12, 16, 19, 23], [4, 2, 14, 17, 21], [6, 4, 9, 16, 19], [10, 4, 5, 12, 16], [14, 2, 14, 17, 21], [16, 3, 7, 14, 17], [19, 3, 12, 16, 19]],
      drums: every(0, 19, 1),
    },
    theirs: {
      root: 73.42, lead: 'triangle', vol: 0.1,
      tune: [[6, 15, 1], [7, 19, 1], [8, 22, 2], [12, 15, 1], [13, 19, 1], [14, 20, 2], [18, 15, 1], [19, 12, 3]],
      chords: [[0, 6, 12, 15], [6, 6, 8, 15, 19], [12, 6, 5, 12, 15], [18, 4, 7, 10, 14]],
      drums: every(1, 21, 2),
    },
  },
  // Chamber music: struck notes, then everyone at once. The empty chair gets the same bars without the bass.
  diplomatic: {
    mine: {
      root: 87.31, lead: 'triangle', vol: 0.13, ring: true, under: -8,
      tune: [[0, 28, 1], [0.5, 31, 1], [1, 36, 1.5], [2, 35, 1], [2.5, 31, 1], [3, 28, 1.5], [6, 24, 1], [6.5, 28, 1], [7, 31, 1], [7.5, 36, 2], [9, 38, 1], [9.5, 36, 1], [10, 33, 1.5], [11.5, 31, 1], [12, 33, 1], [12.5, 35, 1], [13, 36, 3]],
      chords: [[0, 3, 12, 16, 19], [3, 3, 9, 16, 21], [6, 3, 5, 12, 21], [9, 3, 2, 14, 17], [12, 1, 7, 14, 23], [13, 3, 0, 12, 19, 28]],
    },
    theirs: {
      root: 87.31, lead: 'sine', vol: 0.12, ring: true,
      tune: [[0, 27, 1.5], [1, 31, 1.5], [2, 34, 2], [6, 27, 1.5], [7, 24, 2], [9, 26, 1.5], [10, 22, 2.5], [13, 19, 3]],
      chords: [[6, 4, 20, 24], [10, 3, 17, 20], [13, 3, 12, 19]],
    },
  },
  // Slow bass, brass that never hurries. Theirs keeps the beam's rhythm and leaves the tune out.
  military: {
    mine: {
      root: 65.41, lead: 'sawtooth', vol: 0.05, under: -12,
      tune: [[0, 12, 3], [4, 19, 3], [8, 24, 2], [10, 22, 1], [11, 24, 1], [12, 27, 2.5], [15, 26, 1], [16, 24, 1], [17, 22, 1], [18, 19, 1], [19, 24, 3]],
      chords: [[0, 8, 0, 12], [8, 4, 0, 12, 19], [12, 3, 8, 15, 20], [15, 2, 10, 17, 22], [17, 2, 7, 14, 19], [19, 3, 0, 12, 16, 19]],
      drums: [0, 3, 4, 7, 8, 9.5, 10, 12, 13.5, 14, 16, 17.5, 18, 19],
    },
    theirs: {
      root: 58.27, lead: 'sawtooth', vol: 0.04,
      tune: [[8, 12, 2], [12, 13, 2], [16, 12, 2], [19, 7, 3]],
      chords: [[0, 8, 0, 7], [8, 4, 0, 12, 15], [12, 4, 1, 13, 17], [16, 3, 0, 12, 15], [19, 3, 0, 6]],
      drums: every(0, 22, 4),
    },
  },
  // Open fifths and high bells, like looking up. Theirs has one bell, further off.
  scientific: {
    mine: {
      root: 82.41, lead: 'sine', vol: 0.15, ring: true,
      tune: [[0, 36, 2], [1, 31, 2], [2, 38, 2], [3, 43, 2.5], [5, 40, 2], [6, 38, 1.5], [7, 43, 2], [8, 45, 2], [9, 43, 1.5], [10, 38, 1.5], [11, 40, 1.5], [12, 48, 3], [12.5, 43, 2.5], [13, 40, 2]],
      chords: [[0, 5, 12, 19, 26], [5, 3, 5, 12, 21], [8, 2, 9, 16, 23], [10, 2, 7, 14, 21], [12, 3, 0, 12, 16, 23]],
    },
    theirs: {
      root: 82.41, lead: 'sine', vol: 0.1, ring: true,
      tune: [[1, 31, 2], [3, 27, 2], [5, 31, 2], [8, 26, 2], [10, 24, 2], [12, 19, 3]],
      chords: [[0, 5, 12, 19], [5, 4, 8, 15], [9, 3, 5, 12], [12, 3, 0, 7]],
    },
  },
  // A hymn that stands up when the hall does. Theirs is the same hymn from the back row.
  nobel_peace: {
    mine: {
      root: 87.31, lead: 'triangle', vol: 0.11, under: -4,
      tune: [[0, 19, 1], [1, 24, 2], [3, 23, 1], [4, 21, 1], [5, 19, 1], [6, 21, 1], [7, 24, 1], [8, 28, 2], [10, 26, 1], [11, 24, 1], [12, 26, 1], [13, 28, 1], [14, 31, 1], [15, 28, 0.5], [15.5, 26, 0.5], [16, 24, 2]],
      chords: [[0, 3, 12, 16, 19], [3, 3, 9, 12, 16], [6, 2, 5, 12, 17], [8, 2, 12, 16, 19], [10, 2, 9, 12, 16], [12, 2, 5, 14, 17], [14, 2, 7, 14, 17], [16, 2, 0, 12, 16, 24]],
      drums: [6, 10, 12, 14, 15, 16],
    },
    theirs: {
      root: 77.78, lead: 'sine', vol: 0.13,
      tune: [[1, 24, 2], [3, 23, 1], [4, 21, 2], [7, 24, 1], [8, 27, 2], [10, 26, 1], [11, 24, 1], [13, 22, 2], [16, 19, 2]],
      chords: [[0, 6, 9, 12, 16], [6, 4, 5, 12, 15], [10, 3, 8, 12, 15], [13, 3, 10, 14, 17], [16, 2, 0, 7, 12]],
    },
  },
  // A run that climbs with the bars, four bars of it, and then the lamp: one great chord, or one small one.
  points: {
    mine: {
      root: 73.42, lead: 'square', vol: 0.06, under: -12,
      tune: [
        ...[12, 15, 19, 15, 12, 15, 20, 15, 14, 17, 20, 17, 14, 17, 22, 17, 15, 19, 22, 19, 17, 20, 24, 20, 19, 23, 26, 29].map((step, i): Note => [4 + i / 2, step, 0.45]),
        [18, 31, 1], [19, 28, 0.5], [19.5, 31, 0.5], [20, 36, 2], [22, 35, 0.5], [22.5, 33, 0.5], [23, 36, 3],
      ],
      chords: [[4, 4, 0, 12], [8, 4, 2, 14], [12, 3, 3, 15], [15, 1.5, 5, 17], [16.5, 1.5, 7, 19], [18, 2, 12, 16, 19], [20, 2, 5, 17, 21], [22, 1, 7, 19, 23], [23, 3, 0, 12, 16, 24]],
      drums: [...every(4, 18, 1), 18, 20, 22, 23],
    },
    theirs: {
      root: 69.3, lead: 'square', vol: 0.045,
      tune: [
        ...[12, 15, 18, 15, 12, 15, 18, 15, 13, 16, 19, 16, 13, 16, 19, 16, 14, 17, 20, 17, 14, 17, 20, 17, 15, 18, 21, 24].map((step, i): Note => [4 + i / 2, step, 0.4]),
        [18, 15, 2], [20, 14, 1], [21, 12, 1], [22, 7, 4],
      ],
      chords: [[4, 4, 0, 12], [8, 4, 1, 13], [12, 4, 2, 14], [16, 2, 3, 15], [18, 4, 0, 12, 15], [22, 4, 0, 7, 12]],
      drums: [...every(4, 18, 1), 18],
    },
  },
};

const drum = (at: number, vol = 0.24): Voice[] => [
  { at, dur: 0.5, vol, freq: 92, to: 36, wave: 'sine' },
  { at, dur: 0.12, vol: vol * 0.3, freq: 300, wave: 'noise', filter: 'lowpass' },
];
const tick = (at: number, vol = 0.1): Voice[] => [{ at, dur: 0.03, vol, freq: 2600, wave: 'noise', filter: 'bandpass' }];
const wind = (at: number, dur: number, vol: number, low = 260, high = 520): Voice => ({ at, dur, vol, freq: low, to: high, wave: 'noise', filter: 'bandpass' });

/** What the picture itself can be heard doing. */
const FOLEY: Partial<Record<EndType, (mine: boolean) => Voice[]>> = {
  hegemonic: mine => [wind(0, 3.4, mine ? 0.09 : 0.12), ...[0.9, 1.8, 2.7].flatMap(at => [
    { at, dur: 0.06, vol: 0.13, freq: 3400, wave: 'noise', filter: 'highpass' } as Voice,
    { at, dur: 0.5, vol: 0.1, freq: 140, to: 52, wave: 'triangle' } as Voice,
  ])],
  // The hook lets go, and a horn answers.
  economic: mine => [...drum(2.4, 0.3), { at: 2.4, dur: 0.2, vol: 0.12, freq: 900, wave: 'noise', filter: 'bandpass' },
    { at: 3, dur: 1.6, vol: mine ? 0.09 : 0.05, freq: 116.5, wave: 'sawtooth' }, { at: 3, dur: 1.6, vol: mine ? 0.07 : 0.04, freq: 146.8, wave: 'sawtooth' }],
  // The pen, then the seal
  diplomatic: () => [...[0.5, 0.75, 0.95, 1.15, 1.35, 1.6, 1.85, 2.15].map((at): Voice => ({ at, dur: 0.12, vol: 0.05, freq: 3000 + (at * 977) % 900, wave: 'noise', filter: 'bandpass' })), ...drum(3, 0.3)],
  military: mine => [0.2, 1.8].map((at): Voice => ({ at, dur: 1.2, vol: mine ? 0.12 : 0.09, freq: mine ? 1174.7 : 932.3, wave: 'sine', ring: true })),
  nobel_peace: mine => (mine ? [
    // The hall: many small claps, thinning out
    ...Array.from({ length: 35 }, (_, i): Voice => ({ at: 6 + i * 0.054 + ((i * 7) % 5) * 0.009, dur: 0.035, vol: 0.05 * (1 - i / 52), freq: 1500 + ((i * 531) % 1400), wave: 'noise', filter: 'bandpass' })),
  ] : [wind(5.6, 2.3, 0.035, 1300, 1700)]),
  points: () => {
    const [clock, race, lamp] = shotsOf('points');
    const { beat } = PLANS.points;
    return [
      ...every(clock.from, clock.to, beat).flatMap(at => tick(at, 0.2)), ...drum(race.from - 0.02, 0.3),
      ...every(race.from, race.to, beat / 2).flatMap(at => tick(at, 0.05)), ...drum(lamp.from, 0.36),
    ];
  },
};

/** The endings that nobody wins. They are short of notes on purpose. */
const FALLS: Partial<Record<EndType, () => Voice[]>> = {
  // A little wind and a radio. Then nothing at all for two seconds, and after that almost nothing.
  nuclear_apocalypse: () => [
    wind(0, 2.6, 0.07), { at: 0.5, dur: 0.09, vol: 0.05, freq: 880, wave: 'sine' }, { at: 1.1, dur: 0.09, vol: 0.05, freq: 880, wave: 'sine' },
    wind(5, 3.6, 0.035, 160, 220), { at: 5.6, dur: 3, vol: 0.08, freq: 55, wave: 'sine' },
  ],
  // The telephone, and outside the window a song with the bass coming through the wall.
  regime_collapse: () => {
    const voices: Voice[] = [];
    for (const from of [0, 1.5]) for (let i = 0; i < 8; i++)
      voices.push({ at: from + i * 0.1, dur: 0.09, vol: 0.05, freq: i % 2 ? 1318.5 : 1046.5, wave: 'triangle' });
    [[4, 0], [5, 0], [6, 3], [7, 5], [8, 3], [9, 0]].forEach(([b, s]) => {
      voices.push({ at: b * 0.75, dur: 0.6, vol: 0.09, freq: 110 * 2 ** (s / 12), wave: 'triangle' }, ...drum(b * 0.75, 0.09));
    });
    [[5, 24, 2], [7, 22, 1], [8, 19, 2.5]].forEach(([b, s, d]) =>
      voices.push({ at: b * 0.75, dur: d * 0.75, vol: 0.09, freq: 110 * 2 ** (s / 12), wave: 'sine', ring: true }));
    return voices;
  },
  // One bugle, no drums, and the wind has the last word.
  total_defeat: () => [
    wind(0, 4, 0.07), wind(4, 4.5, 0.08, 420, 200),
    ...[[0.5, 0, 1.2], [1.75, 5, 1.2], [3, 9, 0.9], [4, 5, 1.4], [5.5, 9, 0.9], [6.5, 12, 1.2], [7.75, 9, 0.6], [8.5, 5, 2.4]].map(([b, s, d]): Voice =>
      ({ at: b * 0.78, dur: d * 0.78, vol: 0.12, freq: 233.1 * 2 ** (s / 12), wave: 'triangle' })),
    { at: 3.1, dur: 5.4, vol: 0.06, freq: 87.3, wave: 'sine' },
  ],
  // Water, and a scale that never comes home.
  climate_catastrophe: () => [
    ...every(0, 8, 2).map((at): Voice => ({ at, dur: 2.2, vol: 0.06, freq: 420, to: 180, wave: 'noise', filter: 'lowpass' })),
    ...[[0, 28, 2], [1.5, 26, 2], [3, 23, 2.5], [5, 28, 2], [6.5, 21, 2], [8, 18, 2.5]].map(([b, s, d]): Voice =>
      ({ at: b * 0.8, dur: d * 0.8, vol: 0.12, freq: 73.42 * 2 ** (s / 12), wave: 'sine', ring: true })),
    { at: 0, dur: 4, vol: 0.09, freq: 73.42, wave: 'sine' }, { at: 3.8, dur: 5, vol: 0.09, freq: 61.74, wave: 'sine' },
  ],
};

/** After these nothing is played until the player leaves. */
export const staysSilent = (type: EndType): boolean =>
  type === 'nuclear_apocalypse' || type === 'climate_catastrophe' || type === 'total_defeat';

/** The music of one ending, written on the same beats as its cuts. */
export const endingCue = ({ type, side }: Reading): Voice[] => {
  const fall = FALLS[type];
  if (fall) return fall();
  const mine = side === 'mine';
  const { root, lead, vol, tune, chords, drums = [], under, ring } = PIECES[type as Won][mine ? 'mine' : 'theirs'];
  const { beat } = PLANS[type];
  const hz = (step: number): number => root * 2 ** (step / 12);
  const voices: Voice[] = [];
  /** Seconds, or null for what was written into a part that is cut out. What reaches over a cut is shortened by it. */
  const placed = (from: number, beats: number): { at: number; dur: number } | null => {
    const at = beatAfterCuts(type, from);
    const left = beatAfterCuts(type, from + beats) - at;
    return left < 0.2 ? null : { at: at * beat, dur: left * beat };
  };
  for (const [b, step, beats] of tune) {
    const when = placed(b, beats);
    if (!when) continue;
    voices.push({ ...when, vol, freq: hz(step), wave: lead, ring });
    if (under !== undefined) voices.push({ ...when, vol: 0.05, freq: hz(step + under), wave: 'triangle', ring });
  }
  for (const [b, beats, ...steps] of chords) {
    const when = placed(b, beats);
    if (!when) continue;
    steps.forEach((step, i) => voices.push({ ...when, vol: i === 0 ? 0.13 : 0.055, freq: hz(step), wave: 'triangle' }));
    if (mine) voices.push({ ...when, vol: 0.13, freq: hz(steps[0] > 11 ? steps[0] - 12 : steps[0]), wave: 'sine' });
  }
  drums.forEach(b => {
    const when = placed(b, 0.5);
    if (when) voices.push(...drum(when.at, mine ? 0.2 : 0.13));
  });
  // Every cut is marked, softly.
  shotsOf(type).slice(1).forEach(shot => voices.push(...drum(shot.from, mine ? 0.3 : 0.2)));
  voices.push(...(FOLEY[type]?.(mine) ?? []));
  return voices;
};
