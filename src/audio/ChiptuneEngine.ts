// Chiptune music and effects engine - 60+ second loops per faction.
// No public method throws: without working audio the game simply stays silent.
import { getSettings, subscribeSettings } from '../features/settings/settingsStore';
import type { Settings } from '../features/settings/settingsStore';

export type TensionMood = 'peaceful' | 'tense' | 'crisis' | 'combat' | 'menu' | 'victory' | 'defeat';
/** How many layers of strength lie on the match song: none, a pulse, a drive on top, and the last turns. */
export type Intensity = 0 | 1 | 2 | 3;
type FactionStyle = 'usa' | 'russia' | 'china' | 'eu' | 'canada' | 'norway' | 'denmark' | 'neutral';

// Musical notes (A4 = 440Hz)
const NOTES: Record<string, number> = {
  C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.00, A2: 110.00, B2: 123.47,
  'Bb2': 116.54,
  C3: 130.81, 'Db3': 138.59, D3: 146.83, 'Eb3': 155.56, E3: 164.81, F3: 174.61,
  'Gb3': 185.00, G3: 196.00, 'Ab3': 207.65, A3: 220.00, 'Bb3': 233.08, B3: 246.94,
  C4: 261.63, 'Db4': 277.18, D4: 293.66, 'Eb4': 311.13, E4: 329.63, F4: 349.23,
  'Gb4': 369.99, G4: 392.00, 'Ab4': 415.30, A4: 440.00, 'Bb4': 466.16, B4: 493.88,
  C5: 523.25, 'Db5': 554.37, D5: 587.33, 'Eb5': 622.25, E5: 659.25, F5: 698.46,
  'Gb5': 739.99, G5: 783.99, 'Ab5': 830.61, A5: 880.00, 'Bb5': 932.33, B5: 987.77,
  C6: 1046.50,
  REST: 0,
};

// ============================================================================
// USA - Patriotic, march-like, major keys (Star-Spangled Banner feel)
// ============================================================================
const USA_SONGS = {
  peaceful: {
    // 8-bar phrases, ~64 beats at 85 BPM = ~45 sec per section
    sections: ['A', 'A', 'B', 'A', 'C', 'B', 'A', 'A'], // ~90 sec total
    melodies: {
      A: [
        'C4','E4','G4','REST','G4','A4','G4','E4','C4','REST','D4','E4','F4','E4','D4','REST',
        'E4','G4','C5','REST','C5','B4','A4','G4','E4','REST','D4','C4','D4','E4','C4','REST',
        'G4','REST','A4','B4','C5','REST','B4','A4','G4','REST','E4','D4','E4','G4','E4','REST',
        'C4','E4','G4','C5','E5','REST','D5','C5','B4','A4','G4','REST','E4','D4','C4','REST',
      ],
      B: [
        'E4','REST','G4','A4','B4','REST','C5','B4','A4','G4','E4','REST','D4','E4','G4','REST',
        'A4','REST','B4','C5','D5','REST','C5','B4','A4','REST','G4','A4','B4','C5','B4','REST',
        'G4','A4','B4','REST','C5','D5','E5','REST','D5','C5','B4','A4','G4','REST','E4','REST',
        'C5','B4','A4','G4','E4','D4','C4','REST','D4','E4','F4','E4','D4','C4','REST','REST',
      ],
      C: [
        'C5','REST','REST','G4','C5','REST','E5','REST','D5','C5','B4','REST','A4','G4','REST','REST',
        'G4','A4','B4','C5','D5','E5','D5','C5','B4','A4','G4','REST','E4','G4','C5','REST',
        'E5','REST','D5','C5','B4','REST','A4','G4','E4','REST','D4','E4','G4','A4','G4','REST',
        'C4','D4','E4','G4','C5','E5','G5','REST','E5','C5','G4','E4','C4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['C2','REST','G2','REST','C3','REST','G2','REST','F2','REST','C3','REST','G2','REST','C2','REST'],
      B: ['A2','REST','E2','REST','A2','REST','E2','REST','G2','REST','D3','REST','G2','REST','C3','REST'],
      C: ['C3','REST','G2','REST','C3','REST','E2','REST','F2','REST','G2','REST','C2','REST','G2','REST'],
    },
    chords: {
      A: [['C4','E4','G4'], ['F4','A4','C5'], ['G4','B4','D5'], ['C4','E4','G4']],
      B: [['A3','C4','E4'], ['G3','B3','D4'], ['F3','A3','C4'], ['G3','B3','D4']],
      C: [['C4','E4','G4'], ['G3','B3','D4'], ['A3','C4','E4'], ['G3','B3','D4']],
    },
  },
  tense: {
    sections: ['A', 'B', 'A', 'C', 'B', 'A'],
    melodies: {
      A: [
        'E4','REST','G4','REST','A4','G4','E4','REST','C4','D4','E4','REST','G4','E4','D4','REST',
        'C4','E4','G4','REST','E4','D4','C4','REST','A3','C4','E4','REST','D4','C4','A3','REST',
        'E4','REST','E4','REST','G4','REST','A4','REST','G4','E4','D4','C4','E4','REST','REST','REST',
        'G4','REST','E4','REST','C4','REST','D4','E4','G4','REST','E4','D4','C4','REST','REST','REST',
      ],
      B: [
        'A4','REST','G4','E4','C4','REST','D4','E4','G4','REST','A4','G4','E4','REST','D4','REST',
        'C4','REST','E4','G4','A4','REST','G4','E4','D4','REST','C4','D4','E4','REST','REST','REST',
        'G4','A4','G4','E4','D4','C4','D4','E4','G4','A4','G4','E4','D4','C4','REST','REST',
        'E4','REST','D4','REST','C4','REST','REST','REST','E4','D4','C4','REST','REST','REST','REST','REST',
      ],
      C: [
        'C4','REST','C4','REST','E4','REST','G4','REST','A4','REST','G4','REST','E4','REST','C4','REST',
        'D4','REST','E4','REST','G4','REST','A4','REST','B4','REST','A4','REST','G4','REST','E4','REST',
        'E4','G4','A4','G4','E4','D4','C4','REST','D4','E4','G4','A4','G4','E4','D4','REST',
        'C4','REST','REST','REST','E4','REST','REST','REST','G4','REST','REST','REST','C5','REST','REST','REST',
      ],
    },
    bass: {
      A: ['C2','REST','C2','REST','A2','REST','A2','REST','F2','REST','G2','REST','C2','REST','REST','REST'],
      B: ['A2','REST','E2','REST','A2','REST','E2','REST','F2','REST','G2','REST','A2','REST','REST','REST'],
      C: ['C2','REST','E2','REST','G2','REST','A2','REST','G2','REST','E2','REST','C2','REST','REST','REST'],
    },
    chords: {
      A: [['C4','E4','G4'], ['A3','C4','E4'], ['F3','A3','C4'], ['G3','B3','D4']],
      B: [['A3','C4','E4'], ['E3','G3','B3'], ['F3','A3','C4'], ['G3','B3','D4']],
      C: [['C4','E4','G4'], ['D4','F4','A4'], ['G3','B3','D4'], ['C4','E4','G4']],
    },
  },
  crisis: {
    sections: ['A', 'A', 'B', 'C', 'A', 'B'],
    melodies: {
      A: [
        'A4','REST','E4','A4','G4','E4','REST','D4','E4','REST','A4','G4','E4','D4','REST','REST',
        'E4','G4','A4','REST','G4','E4','D4','REST','C4','D4','E4','G4','E4','D4','C4','REST',
        'A4','REST','A4','REST','E4','REST','A4','REST','G4','E4','D4','REST','E4','REST','REST','REST',
        'E4','A4','G4','E4','D4','C4','D4','E4','A4','G4','E4','D4','C4','REST','REST','REST',
      ],
      B: [
        'E4','REST','Ab4','REST','A4','REST','E4','REST','F4','REST','E4','REST','D4','REST','E4','REST',
        'A4','Ab4','A4','REST','E4','REST','F4','E4','D4','REST','E4','REST','REST','REST','REST','REST',
        'E4','F4','Ab4','A4','Ab4','F4','E4','REST','D4','E4','F4','Ab4','A4','REST','REST','REST',
        'A4','Ab4','F4','E4','D4','E4','F4','Ab4','A4','REST','REST','REST','E4','REST','REST','REST',
      ],
      C: [
        'E4','E4','REST','E4','E4','REST','F4','E4','D4','REST','E4','E4','REST','E4','F4','REST',
        'A4','REST','A4','REST','Ab4','REST','F4','REST','E4','REST','D4','REST','E4','REST','REST','REST',
        'E4','F4','Ab4','A4','E5','REST','D5','C5','A4','REST','Ab4','F4','E4','REST','REST','REST',
        'A4','REST','E4','REST','A4','REST','E4','REST','A4','E4','A4','E4','A4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['A2','REST','A2','E2','A2','REST','D2','REST','E2','REST','A2','REST','E2','REST','A2','REST'],
      B: ['E2','REST','E2','REST','F2','REST','E2','REST','D2','REST','E2','REST','A2','REST','REST','REST'],
      C: ['A2','A2','REST','A2','E2','REST','F2','REST','E2','REST','A2','REST','E2','REST','A2','REST'],
    },
    chords: {
      A: [['A3','C4','E4'], ['D3','F3','A3'], ['E3','G3','B3'], ['A3','C4','E4']],
      B: [['E3','Ab3','B3'], ['F3','A3','C4'], ['E3','G3','B3'], ['A3','C4','E4']],
      C: [['A3','C4','E4'], ['F3','A3','C4'], ['E3','Ab3','B3'], ['A3','C4','E4']],
    },
  },
  combat: {
    sections: ['A', 'B', 'A', 'C', 'B', 'A', 'C', 'A'],
    melodies: {
      A: [
        'G4','G4','B4','D5','G4','B4','D5','REST','C5','B4','G4','D4','G4','B4','D5','G5',
        'D5','B4','G4','D4','G4','B4','D5','REST','E5','D5','B4','G4','D4','G4','B4','D5',
        'G4','G4','G4','B4','D5','G5','D5','B4','G4','D4','G4','B4','D5','G5','D5','B4',
        'G4','B4','D5','G5','B5','G5','D5','B4','G4','D4','G4','REST','REST','REST','REST','REST',
      ],
      B: [
        'C5','C5','E5','G5','C5','E5','G5','REST','D5','C5','G4','E4','G4','C5','E5','C5',
        'G4','E4','C4','G4','C5','E5','G5','REST','E5','D5','C5','G4','E4','G4','C5','E5',
        'C5','REST','C5','REST','E5','REST','G5','REST','E5','C5','G4','E4','C4','REST','REST','REST',
        'G5','E5','C5','G4','E4','C4','G4','C5','E5','G5','E5','C5','G4','REST','REST','REST',
      ],
      C: [
        'D5','D5','Gb5','A5','D5','Gb5','A5','REST','B5','A5','Gb5','D5','A4','D5','Gb5','A5',
        'Gb5','D5','A4','D4','A4','D5','Gb5','REST','A5','Gb5','D5','A4','D4','A4','D5','Gb5',
        'D5','Gb5','A5','D5','Gb5','A5','REST','REST','Gb5','D5','A4','Gb4','D4','REST','REST','REST',
        'A5','Gb5','D5','A4','Gb4','D4','A4','D5','Gb5','A5','REST','REST','D5','REST','REST','REST',
      ],
    },
    bass: {
      A: ['G2','G2','REST','G2','D3','D3','REST','D3','G2','G2','REST','G2','D3','D3','G2','G2'],
      B: ['C3','C3','REST','C3','G2','G2','REST','G2','C3','C3','REST','C3','G2','G2','C3','C3'],
      C: ['D3','D3','REST','D3','A2','A2','REST','A2','D3','D3','REST','D3','A2','A2','D3','D3'],
    },
    chords: {
      A: [['G3','B3','D4'], ['C4','E4','G4'], ['D4','Gb4','A4'], ['G3','B3','D4']],
      B: [['C4','E4','G4'], ['G3','B3','D4'], ['A3','C4','E4'], ['G3','B3','D4']],
      C: [['D4','Gb4','A4'], ['G3','B3','D4'], ['A3','Db4','E4'], ['D4','Gb4','A4']],
    },
  },
};

// ============================================================================
// RUSSIA - Minor keys, Slavic feel, dramatic and melancholic (Kalinka/folk feel)
// ============================================================================
const RUSSIA_SONGS = {
  peaceful: {
    sections: ['A', 'A', 'B', 'A', 'C', 'B', 'A', 'A'],
    melodies: {
      A: [
        'A4','REST','E4','F4','E4','D4','C4','REST','D4','E4','REST','A4','G4','E4','D4','REST',
        'E4','A4','G4','F4','E4','REST','D4','C4','D4','E4','REST','F4','E4','D4','C4','REST',
        'A4','REST','A4','REST','G4','F4','E4','D4','C4','REST','D4','E4','F4','E4','D4','REST',
        'E4','REST','F4','E4','D4','C4','D4','E4','A4','REST','G4','F4','E4','REST','REST','REST',
      ],
      B: [
        'E4','REST','F4','G4','A4','REST','G4','F4','E4','REST','D4','E4','F4','G4','A4','REST',
        'A4','G4','F4','E4','D4','REST','C4','D4','E4','REST','F4','E4','D4','C4','REST','REST',
        'A4','REST','G4','REST','F4','REST','E4','REST','D4','REST','C4','REST','D4','E4','REST','REST',
        'E4','F4','G4','A4','G4','F4','E4','D4','C4','D4','E4','REST','REST','REST','REST','REST',
      ],
      C: [
        'A4','REST','A4','B4','C5','REST','B4','A4','G4','REST','F4','G4','A4','B4','C5','REST',
        'C5','B4','A4','G4','F4','REST','E4','F4','G4','REST','A4','G4','F4','E4','REST','REST',
        'A4','B4','C5','D5','C5','B4','A4','REST','G4','A4','B4','C5','B4','A4','G4','REST',
        'F4','G4','A4','B4','A4','G4','F4','E4','D4','E4','F4','G4','A4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['A2','REST','E2','REST','A2','REST','D2','REST','E2','REST','A2','REST','E2','REST','A2','REST'],
      B: ['E2','REST','A2','REST','D2','REST','A2','REST','E2','REST','A2','REST','E2','REST','A2','REST'],
      C: ['A2','REST','A2','REST','G2','REST','F2','REST','E2','REST','A2','REST','E2','REST','A2','REST'],
    },
    chords: {
      A: [['A3','C4','E4'], ['D3','F3','A3'], ['E3','G3','B3'], ['A3','C4','E4']],
      B: [['E3','G3','B3'], ['A3','C4','E4'], ['D3','F3','A3'], ['E3','G3','B3']],
      C: [['A3','C4','E4'], ['G3','B3','D4'], ['F3','A3','C4'], ['E3','G3','B3']],
    },
  },
  tense: {
    sections: ['A', 'B', 'A', 'C', 'B', 'A'],
    melodies: {
      A: [
        'A4','REST','Ab4','A4','E4','REST','F4','E4','D4','REST','E4','F4','Ab4','A4','REST','REST',
        'E4','F4','Ab4','REST','A4','Ab4','F4','E4','REST','D4','E4','F4','REST','E4','D4','REST',
        'A4','Ab4','A4','REST','E4','Ab4','A4','REST','F4','E4','D4','REST','E4','REST','REST','REST',
        'Ab4','A4','Ab4','F4','E4','D4','E4','F4','Ab4','A4','REST','REST','E4','REST','REST','REST',
      ],
      B: [
        'E4','REST','E4','F4','Ab4','REST','A4','Ab4','F4','E4','D4','REST','E4','REST','REST','REST',
        'Ab4','REST','A4','Ab4','F4','REST','E4','D4','E4','REST','F4','Ab4','A4','REST','REST','REST',
        'E4','F4','Ab4','A4','B4','A4','Ab4','F4','E4','D4','E4','REST','REST','REST','REST','REST',
        'A4','Ab4','F4','E4','D4','E4','F4','Ab4','A4','REST','REST','REST','E4','REST','REST','REST',
      ],
      C: [
        'E4','REST','E4','REST','Ab4','REST','A4','REST','B4','REST','A4','REST','Ab4','REST','E4','REST',
        'F4','Ab4','A4','Ab4','F4','E4','D4','E4','F4','Ab4','A4','REST','Ab4','F4','E4','REST',
        'E4','Ab4','A4','E5','Ab4','A4','E4','REST','D4','E4','F4','Ab4','A4','REST','REST','REST',
        'A4','REST','Ab4','REST','F4','REST','E4','REST','D4','REST','E4','REST','A4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['A2','REST','A2','E2','F2','REST','F2','C3','E2','REST','E2','B2','A2','REST','A2','REST'],
      B: ['E2','REST','E2','REST','F2','REST','E2','REST','D2','REST','E2','REST','A2','REST','REST','REST'],
      C: ['E2','REST','E2','REST','F2','REST','F2','REST','E2','REST','A2','REST','E2','REST','A2','REST'],
    },
    chords: {
      A: [['A3','C4','E4'], ['F3','A3','C4'], ['E3','Ab3','B3'], ['A3','C4','E4']],
      B: [['E3','Ab3','B3'], ['F3','A3','C4'], ['D3','F3','A3'], ['E3','Ab3','B3']],
      C: [['E3','Ab3','B3'], ['F3','A3','C4'], ['E3','G3','B3'], ['A3','C4','E4']],
    },
  },
  crisis: {
    sections: ['A', 'A', 'B', 'C', 'A', 'B'],
    melodies: {
      A: [
        'E4','F4','Ab4','E4','F4','Ab4','A4','REST','B4','A4','Ab4','F4','E4','REST','E4','REST',
        'Ab4','B4','A4','Ab4','F4','E4','REST','REST','E4','F4','Ab4','A4','Ab4','F4','E4','REST',
        'E4','REST','Ab4','REST','A4','REST','B4','REST','A4','Ab4','F4','E4','D4','REST','E4','REST',
        'Ab4','A4','B4','A4','Ab4','F4','E4','D4','E4','F4','Ab4','A4','REST','REST','E4','REST',
      ],
      B: [
        'B4','REST','A4','Ab4','F4','E4','D4','E4','F4','Ab4','A4','B4','A4','Ab4','F4','REST',
        'E4','REST','E4','REST','F4','Ab4','A4','REST','B4','A4','Ab4','F4','E4','REST','REST','REST',
        'A4','B4','A4','Ab4','F4','E4','D4','E4','F4','Ab4','A4','REST','REST','REST','REST','REST',
        'E4','F4','Ab4','A4','B4','C5','B4','A4','Ab4','F4','E4','REST','REST','REST','REST','REST',
      ],
      C: [
        'E4','E4','Ab4','E4','B4','A4','Ab4','E4','F4','E4','Ab4','B4','A4','Ab4','E4','REST',
        'B4','A4','Ab4','E4','F4','Ab4','A4','B4','E5','B4','A4','Ab4','E4','Ab4','A4','B4',
        'E4','Ab4','B4','E4','Ab4','B4','A4','Ab4','F4','E4','D4','E4','REST','REST','REST','REST',
        'A4','Ab4','F4','E4','D4','E4','F4','Ab4','A4','B4','A4','Ab4','E4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['E2','E2','REST','E2','F2','F2','REST','F2','A2','A2','REST','A2','E2','REST','E2','REST'],
      B: ['B2','REST','A2','REST','F2','REST','E2','REST','D2','REST','E2','REST','A2','REST','REST','REST'],
      C: ['E2','E2','E2','REST','A2','A2','A2','REST','D2','D2','D2','REST','E2','E2','E2','E2'],
    },
    chords: {
      A: [['E3','Ab3','B3'], ['F3','A3','C4'], ['A3','C4','E4'], ['E3','Ab3','B3']],
      B: [['B3','D4','Gb4'], ['A3','C4','E4'], ['F3','A3','C4'], ['E3','Ab3','B3']],
      C: [['E3','Ab3','B3'], ['A3','C4','E4'], ['D3','F3','A3'], ['E3','Ab3','B3']],
    },
  },
  combat: {
    sections: ['A', 'B', 'A', 'C', 'B', 'A', 'C', 'A'],
    melodies: {
      A: [
        'E4','E4','Ab4','E4','B4','A4','Ab4','E4','F4','E4','Ab4','B4','A4','Ab4','E4','REST',
        'B4','A4','Ab4','E4','F4','Ab4','A4','B4','E5','B4','A4','Ab4','E4','Ab4','A4','B4',
        'E4','E4','E4','Ab4','B4','E5','B4','Ab4','E4','F4','E4','Ab4','B4','E5','B4','Ab4',
        'E4','Ab4','B4','E5','Ab5','E5','B4','Ab4','E4','F4','E4','REST','REST','REST','REST','REST',
      ],
      B: [
        'A4','A4','C5','E5','A4','C5','E5','REST','F5','E5','C5','A4','E4','A4','C5','A4',
        'E4','C4','A3','E4','A4','C5','E5','REST','C5','B4','A4','E4','C4','E4','A4','C5',
        'A4','REST','A4','REST','C5','REST','E5','REST','C5','A4','E4','C4','A3','REST','REST','REST',
        'E5','C5','A4','E4','C4','A3','E4','A4','C5','E5','C5','A4','E4','REST','REST','REST',
      ],
      C: [
        'B4','B4','D5','Gb5','B4','D5','Gb5','REST','A5','Gb5','D5','B4','Gb4','B4','D5','Gb5',
        'D5','B4','Gb4','D4','Gb4','B4','D5','REST','Gb5','D5','B4','Gb4','D4','Gb4','B4','D5',
        'B4','D5','Gb5','B4','D5','Gb5','REST','REST','D5','B4','Gb4','D4','B3','REST','REST','REST',
        'Gb5','D5','B4','Gb4','D4','B3','Gb4','B4','D5','Gb5','REST','REST','B4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['E2','E2','E2','REST','A2','A2','A2','REST','D2','D2','D2','REST','E2','E2','E2','E2'],
      B: ['A2','A2','REST','A2','E2','E2','REST','E2','A2','A2','REST','A2','E2','E2','A2','A2'],
      C: ['B2','B2','REST','B2','Gb2','Gb2','REST','Gb2','B2','B2','REST','B2','Gb2','Gb2','B2','B2'],
    },
    chords: {
      A: [['E3','Ab3','B3'], ['A3','C4','E4'], ['D3','F3','A3'], ['E3','Ab3','B3']],
      B: [['A3','C4','E4'], ['E3','Ab3','B3'], ['F3','A3','C4'], ['E3','Ab3','B3']],
      C: [['B3','D4','Gb4'], ['E3','Ab3','B3'], ['Gb3','A3','Db4'], ['B3','D4','Gb4']],
    },
  },
};

// ============================================================================
// CHINA - Pentatonic scales, traditional feel, C-D-E-G-A pentatonic
// ============================================================================
const CHINA_SONGS = {
  peaceful: {
    sections: ['A', 'A', 'B', 'A', 'C', 'B', 'A', 'A'],
    melodies: {
      A: [
        'E4','REST','G4','A4','REST','C5','A4','REST','G4','E4','REST','D4','E4','REST','G4','REST',
        'C5','A4','G4','REST','E4','D4','REST','C4','D4','E4','G4','REST','A4','G4','E4','REST',
        'A4','REST','G4','E4','D4','REST','C4','D4','E4','G4','A4','REST','G4','E4','D4','REST',
        'E4','G4','A4','C5','A4','G4','E4','REST','D4','E4','G4','A4','G4','E4','REST','REST',
      ],
      B: [
        'C5','REST','A4','G4','E4','REST','D4','C4','D4','E4','G4','REST','A4','C5','A4','REST',
        'G4','REST','E4','D4','C4','REST','D4','E4','G4','REST','A4','G4','E4','D4','REST','REST',
        'A4','C5','D5','C5','A4','G4','E4','REST','D4','E4','G4','A4','C5','A4','G4','REST',
        'E4','G4','A4','G4','E4','D4','C4','REST','D4','E4','G4','E4','D4','REST','REST','REST',
      ],
      C: [
        'D5','REST','C5','A4','G4','REST','E4','G4','A4','C5','D5','REST','C5','A4','G4','REST',
        'E4','REST','G4','A4','C5','D5','C5','REST','A4','G4','E4','D4','C4','REST','REST','REST',
        'C5','D5','E5','D5','C5','A4','G4','REST','E4','G4','A4','C5','D5','C5','A4','REST',
        'G4','A4','C5','D5','C5','A4','G4','E4','D4','E4','G4','A4','G4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['C3','REST','REST','G2','REST','REST','A2','REST','REST','E2','REST','REST','G2','REST','C3','REST'],
      B: ['A2','REST','REST','E2','REST','REST','G2','REST','REST','D3','REST','REST','C3','REST','G2','REST'],
      C: ['D3','REST','REST','A2','REST','REST','G2','REST','REST','C3','REST','REST','G2','REST','C3','REST'],
    },
    chords: {
      A: [['C4','E4','G4'], ['D4','G4','A4'], ['E4','G4','C5'], ['C4','E4','G4']],
      B: [['A3','C4','E4'], ['G3','C4','D4'], ['E3','G3','A3'], ['C4','E4','G4']],
      C: [['D4','G4','A4'], ['C4','E4','G4'], ['A3','C4','E4'], ['G3','C4','D4']],
    },
  },
  tense: {
    sections: ['A', 'B', 'A', 'C', 'B', 'A'],
    melodies: {
      A: [
        'D4','REST','E4','G4','REST','A4','C5','REST','A4','G4','REST','E4','D4','REST','E4','REST',
        'G4','A4','C5','REST','D5','C5','A4','REST','G4','E4','D4','REST','E4','G4','A4','REST',
        'D4','REST','D4','REST','E4','REST','G4','REST','A4','G4','E4','D4','REST','REST','REST','REST',
        'E4','G4','A4','G4','E4','D4','C4','D4','E4','G4','A4','REST','G4','E4','D4','REST',
      ],
      B: [
        'A4','REST','C5','D5','E5','REST','D5','C5','A4','REST','G4','A4','C5','D5','REST','REST',
        'E5','D5','C5','A4','G4','REST','E4','G4','A4','REST','C5','A4','G4','E4','REST','REST',
        'D5','REST','C5','A4','G4','REST','E4','D4','C4','D4','E4','G4','A4','REST','REST','REST',
        'A4','C5','D5','C5','A4','G4','E4','D4','E4','G4','A4','REST','REST','REST','REST','REST',
      ],
      C: [
        'E4','REST','E4','REST','G4','REST','A4','REST','C5','REST','D5','REST','C5','REST','A4','REST',
        'G4','A4','C5','D5','E5','D5','C5','A4','G4','E4','D4','REST','E4','G4','A4','REST',
        'E5','REST','D5','C5','A4','REST','G4','E4','D4','REST','C4','D4','E4','G4','A4','REST',
        'C5','D5','E5','D5','C5','A4','G4','E4','D4','E4','G4','A4','REST','REST','REST','REST',
      ],
    },
    bass: {
      A: ['D3','REST','A2','REST','E2','REST','G2','REST','A2','REST','D3','REST','G2','REST','A2','REST'],
      B: ['A2','REST','E3','REST','D3','REST','A2','REST','G2','REST','C3','REST','A2','REST','REST','REST'],
      C: ['E2','REST','A2','REST','C3','REST','D3','REST','A2','REST','E2','REST','A2','REST','REST','REST'],
    },
    chords: {
      A: [['D4','G4','A4'], ['E4','A4','C5'], ['G4','C5','D5'], ['D4','G4','A4']],
      B: [['A3','C4','E4'], ['D4','G4','A4'], ['E4','G4','C5'], ['A3','C4','E4']],
      C: [['E4','G4','A4'], ['A3','D4','E4'], ['C4','E4','G4'], ['D4','G4','A4']],
    },
  },
  crisis: {
    sections: ['A', 'A', 'B', 'C', 'A', 'B'],
    melodies: {
      A: [
        'A4','REST','E4','REST','A4','C5','A4','REST','E4','G4','A4','REST','E4','D4','E4','REST',
        'E4','A4','C5','A4','E4','REST','D4','E4','G4','A4','G4','E4','D4','REST','E4','REST',
        'A4','REST','A4','REST','G4','E4','D4','REST','E4','G4','A4','REST','E4','D4','REST','REST',
        'E4','A4','C5','D5','C5','A4','G4','E4','D4','E4','G4','A4','REST','REST','REST','REST',
      ],
      B: [
        'E5','REST','D5','C5','A4','REST','G4','E4','D4','REST','E4','G4','A4','C5','D5','REST',
        'C5','A4','G4','E4','D4','REST','C4','D4','E4','G4','A4','REST','G4','E4','D4','REST',
        'A4','C5','D5','E5','D5','C5','A4','REST','G4','A4','C5','D5','C5','A4','G4','REST',
        'E4','G4','A4','C5','A4','G4','E4','D4','C4','D4','E4','G4','A4','REST','REST','REST',
      ],
      C: [
        'A4','A4','REST','A4','A4','REST','C5','A4','G4','REST','A4','A4','REST','A4','C5','REST',
        'D5','REST','D5','REST','C5','REST','A4','REST','G4','REST','E4','REST','A4','REST','REST','REST',
        'A4','C5','D5','E5','A5','REST','G5','E5','D5','REST','C5','A4','G4','REST','REST','REST',
        'E5','D5','C5','A4','G4','E4','D4','E4','G4','A4','C5','D5','A4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['A2','REST','A2','E2','A2','REST','D2','REST','E2','REST','A2','REST','E2','REST','A2','REST'],
      B: ['E2','REST','D2','REST','C2','REST','D2','REST','E2','REST','A2','REST','E2','REST','REST','REST'],
      C: ['A2','A2','REST','A2','D2','REST','E2','REST','A2','REST','D2','REST','E2','REST','A2','REST'],
    },
    chords: {
      A: [['A3','C4','E4'], ['D4','G4','A4'], ['E4','G4','A4'], ['A3','C4','E4']],
      B: [['E4','G4','A4'], ['D4','G4','A4'], ['C4','E4','G4'], ['E4','G4','A4']],
      C: [['A3','C4','E4'], ['D4','G4','A4'], ['E4','A4','C5'], ['A3','C4','E4']],
    },
  },
  combat: {
    sections: ['A', 'B', 'A', 'C', 'B', 'A', 'C', 'A'],
    melodies: {
      A: [
        'A4','C5','D5','A4','E4','A4','C5','D5','E5','D5','C5','A4','E4','A4','C5','D5',
        'E5','D5','C5','A4','G4','A4','C5','REST','D5','C5','A4','G4','E4','G4','A4','C5',
        'A4','A4','A4','C5','D5','A5','D5','C5','A4','E4','A4','C5','D5','E5','D5','C5',
        'A4','C5','D5','E5','A5','E5','D5','C5','A4','E4','A4','REST','REST','REST','REST','REST',
      ],
      B: [
        'E5','E5','G5','A5','E5','G5','A5','REST','D5','C5','A4','E4','A4','E5','G5','E5',
        'A4','G4','E4','A4','E5','G5','A5','REST','G5','E5','D5','A4','E4','A4','E5','G5',
        'E5','REST','E5','REST','G5','REST','A5','REST','G5','E5','D5','A4','E4','REST','REST','REST',
        'A5','G5','E5','D5','A4','E4','A4','E5','G5','A5','G5','E5','A4','REST','REST','REST',
      ],
      C: [
        'D5','D5','E5','G5','D5','E5','G5','REST','A5','G5','E5','D5','A4','D5','E5','G5',
        'E5','D5','A4','D4','A4','D5','E5','REST','G5','E5','D5','A4','D4','A4','D5','E5',
        'D5','E5','G5','D5','E5','G5','REST','REST','E5','D5','A4','E4','D4','REST','REST','REST',
        'G5','E5','D5','A4','E4','D4','A4','D5','E5','G5','REST','REST','D5','REST','REST','REST',
      ],
    },
    bass: {
      A: ['A2','A2','REST','A2','E2','E2','REST','E2','A2','A2','REST','A2','E2','E2','A2','A2'],
      B: ['E2','E2','REST','E2','A2','A2','REST','A2','D2','D2','REST','D2','A2','A2','E2','E2'],
      C: ['D2','D2','REST','D2','A2','A2','REST','A2','D2','D2','REST','D2','A2','A2','D2','D2'],
    },
    chords: {
      A: [['A3','C4','E4'], ['D4','G4','A4'], ['E4','G4','A4'], ['A3','C4','E4']],
      B: [['E4','G4','A4'], ['A3','C4','E4'], ['D4','G4','A4'], ['E4','G4','A4']],
      C: [['D4','G4','A4'], ['A3','C4','E4'], ['E4','G4','A4'], ['D4','G4','A4']],
    },
  },
};

// ============================================================================
// EU - Classical European, baroque/romantic feel, refined
// ============================================================================
const EU_SONGS = {
  peaceful: {
    sections: ['A', 'A', 'B', 'A', 'C', 'B', 'A', 'A'],
    melodies: {
      A: [
        'C4','D4','E4','F4','G4','REST','A4','G4','F4','E4','D4','REST','C4','E4','G4','REST',
        'G4','F4','E4','D4','C4','REST','D4','E4','F4','G4','A4','REST','G4','F4','E4','REST',
        'E4','F4','G4','A4','B4','REST','C5','B4','A4','G4','F4','REST','E4','G4','C5','REST',
        'C5','B4','A4','G4','F4','E4','D4','REST','C4','D4','E4','F4','G4','REST','REST','REST',
      ],
      B: [
        'G4','REST','A4','B4','C5','REST','D5','C5','B4','A4','G4','REST','F4','G4','A4','REST',
        'B4','A4','G4','F4','E4','REST','F4','G4','A4','REST','B4','A4','G4','F4','REST','REST',
        'C5','D5','E5','D5','C5','B4','A4','REST','G4','A4','B4','C5','B4','A4','G4','REST',
        'F4','G4','A4','B4','A4','G4','F4','E4','D4','E4','F4','G4','C4','REST','REST','REST',
      ],
      C: [
        'E5','REST','D5','C5','B4','REST','A4','G4','F4','E4','D4','REST','C4','E4','G4','REST',
        'G4','A4','B4','C5','D5','E5','D5','REST','C5','B4','A4','G4','F4','REST','REST','REST',
        'C5','B4','A4','G4','F4','E4','D4','C4','D4','E4','F4','G4','A4','B4','C5','REST',
        'E5','D5','C5','B4','A4','G4','F4','E4','D4','E4','F4','G4','C4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['C3','REST','G2','REST','C3','REST','E2','REST','F2','REST','C3','REST','G2','REST','C3','REST'],
      B: ['G2','REST','D3','REST','G2','REST','B2','REST','E2','REST','G2','REST','D3','REST','G2','REST'],
      C: ['E2','REST','A2','REST','D2','REST','G2','REST','C3','REST','F2','REST','G2','REST','C3','REST'],
    },
    chords: {
      A: [['C4','E4','G4'], ['G3','B3','D4'], ['A3','C4','E4'], ['F3','A3','C4']],
      B: [['G3','B3','D4'], ['E3','G3','B3'], ['F3','A3','C4'], ['G3','B3','D4']],
      C: [['E4','G4','B4'], ['A3','C4','E4'], ['D4','F4','A4'], ['G3','B3','D4']],
    },
  },
  tense: {
    sections: ['A', 'B', 'A', 'C', 'B', 'A'],
    melodies: {
      A: [
        'G4','REST','A4','B4','C5','B4','A4','REST','G4','Gb4','E4','D4','REST','E4','Gb4','REST',
        'B4','A4','G4','Gb4','E4','REST','D4','E4','Gb4','G4','A4','REST','B4','A4','G4','REST',
        'G4','REST','G4','REST','A4','B4','C5','REST','B4','A4','G4','Gb4','E4','REST','REST','REST',
        'B4','A4','G4','Gb4','E4','D4','E4','Gb4','G4','A4','B4','REST','G4','REST','REST','REST',
      ],
      B: [
        'E4','REST','Gb4','G4','A4','REST','B4','A4','G4','Gb4','E4','REST','D4','E4','Gb4','REST',
        'G4','Gb4','E4','D4','C4','REST','D4','E4','Gb4','REST','G4','Gb4','E4','D4','REST','REST',
        'A4','B4','C5','D5','C5','B4','A4','REST','G4','A4','B4','C5','B4','A4','G4','REST',
        'Gb4','G4','A4','B4','A4','G4','Gb4','E4','D4','E4','Gb4','G4','REST','REST','REST','REST',
      ],
      C: [
        'D4','REST','D4','REST','E4','Gb4','G4','REST','A4','REST','B4','REST','A4','REST','G4','REST',
        'Gb4','G4','A4','B4','C5','B4','A4','G4','Gb4','E4','D4','REST','E4','Gb4','G4','REST',
        'B4','REST','A4','G4','Gb4','REST','E4','D4','C4','D4','E4','Gb4','G4','REST','REST','REST',
        'A4','B4','C5','B4','A4','G4','Gb4','E4','D4','E4','Gb4','G4','REST','REST','REST','REST',
      ],
    },
    bass: {
      A: ['G2','REST','D3','REST','G2','REST','B2','REST','E2','REST','G2','REST','D3','REST','G2','REST'],
      B: ['E2','REST','A2','REST','D2','REST','G2','REST','C3','REST','F2','REST','G2','REST','REST','REST'],
      C: ['D2','REST','G2','REST','A2','REST','D3','REST','G2','REST','D2','REST','G2','REST','REST','REST'],
    },
    chords: {
      A: [['G3','B3','D4'], ['E3','G3','B3'], ['C4','E4','G4'], ['D4','Gb4','A4']],
      B: [['E3','G3','B3'], ['A3','C4','E4'], ['D3','Gb3','A3'], ['G3','B3','D4']],
      C: [['D3','Gb3','A3'], ['G3','B3','D4'], ['A3','C4','E4'], ['D4','Gb4','A4']],
    },
  },
  crisis: {
    sections: ['A', 'A', 'B', 'C', 'A', 'B'],
    melodies: {
      A: [
        'D4','REST','F4','A4','D5','REST','C5','Bb4','A4','REST','G4','F4','E4','D4','REST','REST',
        'A4','Bb4','C5','D5','REST','C5','Bb4','A4','G4','F4','REST','E4','F4','G4','A4','REST',
        'D4','REST','D4','REST','F4','A4','D5','REST','C5','Bb4','A4','G4','F4','REST','REST','REST',
        'A4','Bb4','C5','D5','C5','Bb4','A4','G4','F4','G4','A4','Bb4','D4','REST','REST','REST',
      ],
      B: [
        'F4','REST','G4','A4','Bb4','REST','C5','Bb4','A4','G4','F4','REST','E4','F4','G4','REST',
        'A4','G4','F4','E4','D4','REST','E4','F4','G4','REST','A4','G4','F4','E4','REST','REST',
        'Bb4','C5','D5','Eb5','D5','C5','Bb4','REST','A4','Bb4','C5','D5','C5','Bb4','A4','REST',
        'G4','A4','Bb4','C5','Bb4','A4','G4','F4','E4','F4','G4','A4','D4','REST','REST','REST',
      ],
      C: [
        'D5','REST','D5','REST','C5','Bb4','A4','REST','G4','F4','E4','D4','E4','F4','G4','REST',
        'A4','Bb4','C5','D5','Eb5','D5','C5','Bb4','A4','G4','F4','REST','E4','F4','G4','REST',
        'D5','Eb5','F5','Eb5','D5','C5','Bb4','A4','G4','A4','Bb4','C5','D5','REST','REST','REST',
        'A4','Bb4','C5','D5','C5','Bb4','A4','G4','F4','G4','A4','Bb4','D4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['D2','REST','A2','REST','Bb2','REST','F2','REST','A2','REST','D2','REST','A2','REST','D2','REST'],
      B: ['F2','REST','C3','REST','F2','REST','A2','REST','Bb2','REST','F2','REST','C3','REST','REST','REST'],
      C: ['D2','REST','D2','REST','Bb2','REST','A2','REST','G2','REST','D2','REST','A2','REST','D2','REST'],
    },
    chords: {
      A: [['D3','F3','A3'], ['Bb3','D4','F4'], ['A3','C4','E4'], ['D3','F3','A3']],
      B: [['F3','A3','C4'], ['Bb3','D4','F4'], ['G3','Bb3','D4'], ['A3','C4','E4']],
      C: [['D4','F4','A4'], ['Bb3','D4','F4'], ['A3','C4','E4'], ['D3','F3','A3']],
    },
  },
  combat: {
    sections: ['A', 'B', 'A', 'C', 'B', 'A', 'C', 'A'],
    melodies: {
      A: [
        'A4','C5','E5','A4','Ab4','B4','E5','REST','A4','C5','E5','F5','E5','C5','A4','Ab4',
        'E5','C5','A4','Ab4','E4','Ab4','A4','C5','E5','F5','E5','C5','Ab4','A4','REST','E5',
        'A4','A4','A4','C5','E5','A5','E5','C5','A4','Ab4','A4','C5','E5','A5','E5','C5',
        'A4','C5','E5','A5','C6','A5','E5','C5','A4','Ab4','A4','REST','REST','REST','REST','REST',
      ],
      B: [
        'E5','E5','G5','B5','E5','G5','B5','REST','A5','G5','E5','B4','E4','E5','G5','E5',
        'B4','Ab4','E4','B4','E5','G5','B5','REST','G5','E5','C5','B4','Ab4','B4','E5','G5',
        'E5','REST','E5','REST','G5','REST','B5','REST','G5','E5','C5','B4','Ab4','REST','REST','REST',
        'B5','G5','E5','C5','B4','Ab4','B4','E5','G5','B5','G5','E5','B4','REST','REST','REST',
      ],
      C: [
        'D5','D5','F5','A5','D5','F5','A5','REST','Bb5','A5','F5','D5','A4','D5','F5','A5',
        'F5','D5','A4','D4','A4','D5','F5','REST','A5','F5','D5','A4','D4','A4','D5','F5',
        'D5','F5','A5','D5','F5','A5','REST','REST','F5','D5','A4','F4','D4','REST','REST','REST',
        'A5','F5','D5','A4','F4','D4','A4','D5','F5','A5','REST','REST','D5','REST','REST','REST',
      ],
    },
    bass: {
      A: ['A2','A2','REST','A2','E2','E2','REST','E2','A2','A2','REST','A2','E2','E2','A2','A2'],
      B: ['E2','E2','REST','E2','B2','B2','REST','B2','E2','E2','REST','E2','B2','B2','E2','E2'],
      C: ['D2','D2','REST','D2','A2','A2','REST','A2','D2','D2','REST','D2','A2','A2','D2','D2'],
    },
    chords: {
      A: [['A3','C4','E4'], ['E3','Ab3','B3'], ['F3','A3','C4'], ['E3','Ab3','B3']],
      B: [['E3','Ab3','B3'], ['A3','C4','E4'], ['B3','D4','Gb4'], ['E3','Ab3','B3']],
      C: [['D3','F3','A3'], ['Bb3','D4','F4'], ['A3','C4','E4'], ['D3','F3','A3']],
    },
  },
};

// Neutral/Menu (ambient, atmospheric)
const NEUTRAL_SONGS = {
  peaceful: {
    sections: ['A', 'A', 'B', 'A', 'C', 'B', 'A', 'A'],
    melodies: {
      A: [
        'E4','G4','A4','G4','E4','D4','C4','D4','E4','REST','G4','E4','D4','C4','D4','E4',
        'C4','D4','E4','G4','A4','G4','E4','REST','C4','E4','G4','A4','G4','E4','D4','C4',
        'E4','REST','G4','REST','A4','REST','G4','REST','E4','D4','C4','REST','D4','E4','REST','REST',
        'G4','A4','G4','E4','D4','C4','D4','E4','G4','REST','E4','D4','C4','REST','REST','REST',
      ],
      B: [
        'A4','REST','G4','E4','D4','REST','C4','D4','E4','G4','A4','REST','G4','E4','D4','REST',
        'C4','REST','D4','E4','G4','REST','A4','G4','E4','REST','D4','C4','D4','E4','REST','REST',
        'E4','G4','A4','C5','A4','G4','E4','REST','D4','E4','G4','A4','G4','E4','D4','REST',
        'C4','D4','E4','G4','E4','D4','C4','REST','D4','E4','G4','E4','D4','REST','REST','REST',
      ],
      C: [
        'C5','REST','A4','G4','E4','REST','D4','C4','D4','E4','G4','A4','G4','E4','D4','REST',
        'E4','REST','G4','A4','C5','REST','A4','G4','E4','D4','C4','D4','E4','REST','REST','REST',
        'G4','A4','C5','A4','G4','E4','D4','REST','C4','D4','E4','G4','A4','G4','E4','REST',
        'D4','E4','G4','A4','G4','E4','D4','C4','D4','E4','G4','A4','G4','REST','REST','REST',
      ],
    },
    bass: {
      A: ['C2','REST','G2','REST','C2','REST','G2','REST','A2','REST','E2','REST','F2','REST','G2','REST'],
      B: ['A2','REST','E2','REST','A2','REST','E2','REST','C2','REST','G2','REST','A2','REST','E2','REST'],
      C: ['C2','REST','G2','REST','A2','REST','E2','REST','F2','REST','G2','REST','C2','REST','G2','REST'],
    },
    chords: {
      A: [['C4','E4','G4'], ['A3','C4','E4'], ['F3','A3','C4'], ['G3','B3','D4']],
      B: [['A3','C4','E4'], ['E3','G3','B3'], ['F3','A3','C4'], ['G3','B3','D4']],
      C: [['C4','E4','G4'], ['A3','C4','E4'], ['F3','A3','C4'], ['G3','B3','D4']],
    },
  },
  tense: {
    sections: ['A', 'B', 'A', 'C', 'B', 'A'],
    melodies: {
      A: [
        'A4','REST','E4','REST','A4','G4','E4','REST','A4','REST','B4','A4','G4','E4','REST','REST',
        'E4','A4','REST','E4','G4','REST','A4','G4','E4','REST','REST','A4','G4','E4','REST','D4',
        'A4','REST','A4','REST','G4','E4','D4','REST','E4','G4','A4','REST','E4','D4','REST','REST',
        'E4','A4','G4','E4','D4','C4','D4','E4','A4','REST','G4','E4','D4','REST','REST','REST',
      ],
      B: [
        'E4','REST','E4','E4','F4','REST','E4','D4','E4','REST','E4','F4','E4','D4','REST','E4',
        'A4','REST','A4','REST','G4','REST','E4','REST','D4','REST','E4','REST','A4','REST','REST','REST',
        'E4','F4','G4','A4','G4','F4','E4','D4','E4','F4','G4','A4','REST','REST','REST','REST',
        'A4','G4','E4','D4','E4','G4','A4','REST','G4','E4','D4','REST','E4','REST','REST','REST',
      ],
      C: [
        'E4','REST','E4','REST','G4','REST','A4','REST','B4','REST','A4','REST','G4','REST','E4','REST',
        'F4','G4','A4','G4','F4','E4','D4','E4','F4','G4','A4','REST','G4','F4','E4','REST',
        'A4','REST','G4','E4','D4','REST','E4','G4','A4','REST','G4','E4','D4','REST','REST','REST',
        'E4','G4','A4','G4','E4','D4','C4','D4','E4','G4','A4','REST','REST','REST','REST','REST',
      ],
    },
    bass: {
      A: ['A2','REST','A2','A2','E2','REST','E2','E2','D2','REST','D2','D2','A2','REST','A2','A2'],
      B: ['E2','E2','REST','E2','F2','F2','REST','F2','E2','E2','REST','E2','D2','D2','REST','D2'],
      C: ['E2','REST','A2','REST','D2','REST','E2','REST','A2','REST','E2','REST','A2','REST','REST','REST'],
    },
    chords: {
      A: [['A3','C4','E4'], ['E3','G3','B3'], ['D3','F3','A3'], ['A3','C4','E4']],
      B: [['E3','G3','B3'], ['F3','A3','C4'], ['E3','G3','B3'], ['D3','F3','A3']],
      C: [['E3','G3','B3'], ['A3','C4','E4'], ['D3','F3','A3'], ['E3','G3','B3']],
    },
  },
  crisis: RUSSIA_SONGS.crisis,
  combat: RUSSIA_SONGS.combat,
};

// ============================================================================
// Title theme - D minor, a four-note call that climbs and answers itself.
// Written as [step, note, length in steps]; a section is four bars of 16 steps.
// ============================================================================
type ThemeNote = readonly [step: number, note: string, length: number];

interface ThemeSection {
  /** One chord a bar, lowest note first. */
  chords: readonly (readonly [string, string, string])[];
  bass: readonly string[];
  lead: readonly ThemeNote[];
  /** 0 bells and air, 1 a slow pulse, 2 the full band. */
  drive: 0 | 1 | 2;
}

const THEME_ORDER = ['dawn', 'call', 'answer', 'open', 'call', 'answer', 'still', 'open'] as const;

const TITLE_THEME: Record<(typeof THEME_ORDER)[number], ThemeSection> = {
  dawn: {
    chords: [['D4', 'F4', 'A4'], ['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4'], ['C4', 'E4', 'G4']],
    bass: ['D2', 'D2', 'Bb2', 'C2'],
    lead: [[0, 'D5', 10], [10, 'A4', 6], [22, 'G4', 4], [26, 'F4', 6], [32, 'F5', 10], [42, 'D5', 6], [54, 'E5', 10]],
    drive: 0,
  },
  call: {
    chords: [['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4'], ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4']],
    bass: ['D2', 'Bb2', 'F2', 'C2'],
    lead: [
      [0, 'D4', 6], [6, 'A4', 6], [12, 'G4', 4], [16, 'F4', 8], [24, 'D4', 4], [28, 'E4', 4],
      [32, 'F4', 6], [38, 'C5', 6], [44, 'A4', 4], [48, 'G4', 12], [60, 'E4', 4],
    ],
    drive: 1,
  },
  answer: {
    chords: [['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4'], ['G3', 'Bb3', 'D4'], ['A3', 'Db4', 'E4']],
    bass: ['D2', 'Bb2', 'G2', 'A2'],
    lead: [
      [0, 'D4', 6], [6, 'A4', 6], [12, 'C5', 4], [16, 'Bb4', 8], [24, 'A4', 4], [28, 'F4', 4],
      [32, 'G4', 6], [38, 'Bb4', 6], [44, 'D5', 4], [48, 'Db5', 8], [56, 'A4', 8],
    ],
    drive: 1,
  },
  open: {
    chords: [['Bb3', 'D4', 'F4'], ['C4', 'E4', 'G4'], ['D4', 'F4', 'A4'], ['A3', 'Db4', 'E4']],
    bass: ['Bb2', 'C2', 'D2', 'A2'],
    lead: [
      [0, 'D5', 6], [6, 'C5', 2], [8, 'Bb4', 4], [12, 'D5', 4], [16, 'E5', 6], [22, 'D5', 2], [24, 'C5', 4], [28, 'E5', 4],
      [32, 'F5', 8], [40, 'E5', 4], [44, 'D5', 4], [48, 'Db5', 8], [56, 'E5', 4], [60, 'A4', 4],
    ],
    drive: 2,
  },
  still: {
    chords: [['Bb3', 'D4', 'F4'], ['F3', 'A3', 'C4'], ['G3', 'Bb3', 'D4'], ['A3', 'D4', 'E4']],
    bass: ['Bb2', 'F2', 'G2', 'A2'],
    lead: [[0, 'F5', 12], [16, 'C5', 12], [32, 'Bb4', 8], [40, 'D5', 8], [48, 'E5', 14]],
    drive: 0,
  },
};

// Map factions to song data
const FACTION_SONGS: Record<FactionStyle, typeof USA_SONGS> = {
  usa: USA_SONGS,
  russia: RUSSIA_SONGS,
  china: CHINA_SONGS,
  eu: EU_SONGS,
  canada: USA_SONGS, // Similar to USA
  norway: EU_SONGS, // Nordic/European
  denmark: EU_SONGS, // Nordic/European
  neutral: NEUTRAL_SONGS,
};

// ============================================================================
// MUSIC ENGINE CLASS
// ============================================================================

/** One synthesised note or noise burst. Times are seconds after the moment of playing. */
export interface Voice {
  at: number;
  dur: number;
  /** Peak gain, 0-1. */
  vol: number;
  /** Pitch in hertz. For noise, the filter frequency. */
  freq: number;
  /** Pitch at the end of the note, for sweeps. */
  to?: number;
  wave?: OscillatorType | 'noise';
  /** Filter for noise voices. */
  filter?: BiquadFilterType;
  /** A struck note that dies away, like a bell. */
  ring?: boolean;
}

export type SfxName = 'click' | 'alert' | 'success' | 'warning' | 'action';

const SFX: Record<SfxName, Voice[]> = {
  click: [{ at: 0, dur: 0.04, vol: 0.1, freq: 600, wave: 'sine' }],
  alert: [
    { at: 0, dur: 0.08, vol: 0.15, freq: 440 },
    { at: 0.1, dur: 0.08, vol: 0.15, freq: 660 },
  ],
  success: [
    { at: 0, dur: 0.1, vol: 0.12, freq: 523.25, wave: 'sine' },
    { at: 0.1, dur: 0.1, vol: 0.12, freq: 659.25, wave: 'sine' },
    { at: 0.2, dur: 0.15, vol: 0.12, freq: 783.99, wave: 'sine' },
  ],
  warning: [
    { at: 0, dur: 0.12, vol: 0.15, freq: 330 },
    { at: 0.15, dur: 0.12, vol: 0.15, freq: 330 },
  ],
  action: [
    { at: 0, dur: 0.06, vol: 0.12, freq: 200, wave: 'sine' },
    { at: 0.05, dur: 0.06, vol: 0.1, freq: 300, wave: 'sine' },
  ],
};

/** Seconds of music scheduled ahead, enough to ride out a throttled background tab. */
const LOOKAHEAD = 1.2;
const TICK_MS = 100;
const BEATS_PER_SECTION = 64;
const BEATS_PER_BAR = 16;
const UNLOCK_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'touchend'] as const;

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0);

/** Runs audio work and swallows any failure: sound must never stop the game. */
const quietly = <T>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch (error) {
    console.warn('Audio skipped:', error);
    return fallback;
  }
};

export class ChiptuneEngine {
  private audioContext: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  /** One per run of the music, so stopping also silences notes already scheduled. */
  private musicBus: GainNode | null = null;
  /** A short piece of its own, such as the one under the opening scene. The song waits behind it. */
  private cueBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private unavailable = false;
  private isPlaying = false;
  /** Music was asked for before the browser allowed sound; the first gesture starts it. */
  private wanted = false;
  private currentMood: TensionMood = 'peaceful';
  private currentFaction: FactionStyle = 'neutral';
  private bpm = 85;
  private scheduledTime = 0;
  private scheduleInterval: ReturnType<typeof setInterval> | null = null;
  private currentSection = 0;
  private currentSectionBeat = 0;
  /** The level that sounds now, and the one that takes over at the next bar line. */
  private intensity: Intensity = 0;
  private nextIntensity: Intensity = 0;
  private volumeOverride: number | null = null;
  private lastSettings: Settings | null = null;
  private listeners = new Set<(playing: boolean) => void>();

  constructor() {
    quietly(() => {
      this.lastSettings = getSettings();
      subscribeSettings(() => this.onSettingsChange());
    }, undefined);
    quietly(() => {
      if (typeof window === 'undefined') return;
      UNLOCK_EVENTS.forEach(type =>
        window.addEventListener(type, this.unlock, { capture: true, passive: true }));
    }, undefined);
  }

  /**
   * First gesture anywhere wakes the audio. The audio button is left out: it wakes the context
   * from its own click handler, so its label cannot change between press and release.
   */
  private unlock = (event: Event): void => {
    quietly(() => {
      const target = event.target as Element | null;
      if (target?.closest?.('[data-audio-control]')) return;
      if (!this.initAudio()) return;
      if (this.wanted) this.start();
      else this.resume();
    }, undefined);
  };

  private initAudio(): boolean {
    if (this.audioContext) return true;
    // A context made before the first gesture only earns a browser warning. Older browsers cannot say.
    if (this.unavailable || globalThis.navigator?.userActivation?.hasBeenActive === false) return false;
    try {
      const scope = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
      const Ctor = scope.AudioContext || scope.webkitAudioContext;
      if (!Ctor) {
        this.unavailable = true;
        return false;
      }
      const context = new Ctor();
      const master = context.createGain();
      const sfx = context.createGain();
      const music = context.createGain();
      master.connect(context.destination);
      sfx.connect(master);
      music.connect(master);
      this.audioContext = context;
      this.sfxGain = sfx;
      this.musicGain = music;
      context.onstatechange = () => this.notify();
      this.applyGains();
      return true;
    } catch (error) {
      this.unavailable = true;
      console.warn('Web Audio is not available:', error);
      return false;
    }
  }

  private resume(): void {
    quietly(() => {
      const context = this.audioContext;
      if (!context || context.state === 'running' || context.state === 'closed') return;
      context.resume()?.then(() => this.notify(), () => undefined);
    }, undefined);
  }

  private isRunning(): boolean {
    return this.audioContext?.state === 'running';
  }

  private musicLevel(): number {
    const settings = getSettings();
    if (settings.muted) return 0;
    return clamp01(this.volumeOverride ?? settings.musicVolume / 100) * 0.8;
  }

  private applyGains(): void {
    quietly(() => {
      const context = this.audioContext;
      if (!context || !this.sfxGain || !this.musicGain) return;
      const settings = getSettings();
      const at = Math.max(0, context.currentTime);
      this.musicGain.gain.setValueAtTime(this.musicLevel(), at);
      this.sfxGain.gain.setValueAtTime(settings.muted ? 0 : clamp01(settings.sfxVolume / 100), at);
    }, undefined);
  }

  private onSettingsChange(): void {
    quietly(() => {
      const next = getSettings();
      if (next.musicVolume !== this.lastSettings?.musicVolume) this.volumeOverride = null;
      this.lastSettings = next;
      this.applyGains();
      this.notify();
    }, undefined);
  }

  private notify(): void {
    this.listeners.forEach(fn => quietly(() => fn(this.isPlaying), undefined));
  }

  /** Calls fn when music starts or stops, or when the browser allows or suspends sound. */
  public subscribe(fn: (playing: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  /** One oscillator note with an envelope that always fits inside the note. */
  private playNote(
    out: AudioNode,
    frequency: number,
    startTime: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'triangle',
    slideTo?: number,
    ring = false,
  ): void {
    const context = this.audioContext;
    if (!context || !(frequency > 0) || !Number.isFinite(startTime) || !(duration > 0)) return;

    const start = Math.max(startTime, context.currentTime, 0);
    const length = Math.max(duration, 0.02);
    const attack = Math.min(0.02, length * 0.25);
    const release = Math.min(0.15, length * 0.4);
    const decay = Math.min(0.1, length - attack - release);
    const sustain = volume * 0.6;

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();

    filter.type = 'lowpass';
    filter.frequency.value = 2000;
    filter.Q.value = 1;

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo && slideTo > 0) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + length);

    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + attack);
    if (ring) {
      gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    } else {
      gain.gain.linearRampToValueAtTime(sustain, start + attack + decay);
      gain.gain.setValueAtTime(sustain, Math.max(start + attack + decay, start + length - release));
      gain.gain.linearRampToValueAtTime(0, start + length);
    }

    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    oscillator.start(start);
    oscillator.stop(start + length + 0.05);
  }

  private getNoise(context: AudioContext): AudioBuffer {
    if (!this.noiseBuffer) {
      const size = Math.max(1, Math.floor(context.sampleRate * 0.5));
      this.noiseBuffer = context.createBuffer(1, size, context.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuffer;
  }

  private playNoise(
    out: AudioNode,
    startTime: number,
    duration: number,
    volume: number,
    filterType: BiquadFilterType,
    frequency: number,
    sweepTo?: number,
  ): void {
    const context = this.audioContext;
    if (!context || !Number.isFinite(startTime) || !(duration > 0)) return;
    const start = Math.max(startTime, context.currentTime, 0);
    // A sweep is a gust that swells and dies, looped to last; a plain burst only decays.
    const swept = sweepTo !== undefined && sweepTo > 0;
    const length = Math.min(duration, swept ? 2 : 0.5);

    const source = context.createBufferSource();
    source.buffer = this.getNoise(context);
    const filter = context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    const gain = context.createGain();
    if (swept) {
      source.loop = true;
      filter.frequency.setValueAtTime(frequency, start);
      filter.frequency.exponentialRampToValueAtTime(sweepTo, start + length);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(volume, start + length * 0.45);
    } else {
      gain.gain.setValueAtTime(Math.max(volume, 0.001), start);
    }
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    source.start(start);
    source.stop(start + length);
  }

  private playArpeggio(out: AudioNode, notes: string[], startTime: number, totalDuration: number, volume: number): void {
    const step = totalDuration / notes.length;
    notes.forEach((note, i) => {
      const freq = NOTES[note];
      if (freq) this.playNote(out, freq, startTime + i * step, step * 0.9, volume, 'sine');
    });
  }

  private playDrum(out: AudioNode, startTime: number, type: 'kick' | 'snare' | 'hihat', soft: boolean): void {
    const context = this.audioContext;
    if (!context) return;
    const level = soft ? 0.5 : 1.0;

    if (type === 'kick') {
      const start = Math.max(startTime, context.currentTime, 0);
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(100, start);
      oscillator.frequency.exponentialRampToValueAtTime(30, start + 0.15);
      gain.gain.setValueAtTime(0.3 * level, start);
      gain.gain.exponentialRampToValueAtTime(0.01, start + 0.2);
      oscillator.connect(gain);
      gain.connect(out);
      oscillator.start(start);
      oscillator.stop(start + 0.2);
    } else if (type === 'snare') {
      this.playNoise(out, startTime, 0.08, 0.15 * level, 'bandpass', 2500);
    } else {
      this.playNoise(out, startTime, 0.04, 0.06 * level, 'highpass', 9000);
    }
  }

  private getSongData() {
    const songs = FACTION_SONGS[this.currentFaction] || NEUTRAL_SONGS;
    const moodKey = this.currentMood === 'menu' || this.currentMood === 'victory' || this.currentMood === 'defeat'
      ? 'peaceful' : this.currentMood;
    return songs[moodKey] || songs.peaceful;
  }

  private playTheme(out: AudioNode, time: number, step: number): void {
    const section = TITLE_THEME[THEME_ORDER[this.currentSection % THEME_ORDER.length]];
    const beat = this.currentSectionBeat;
    const bar = Math.floor(beat / 16);
    const inBar = beat % 16;
    const chord = section.chords[bar];
    const { drive } = section;

    for (const [at, name, length] of section.lead) {
      if (at !== beat) continue;
      const pitch = NOTES[name];
      if (drive === 0) {
        this.playNote(out, pitch, time, step * length * 1.6, 0.13, 'sine', undefined, true);
        this.playNote(out, pitch, time + step * 3, step * length, 0.045, 'sine', undefined, true);
      } else {
        this.playNote(out, pitch, time, step * length * 0.92, 0.09, 'square');
        this.playNote(out, pitch / 2, time, step * length * 0.92, 0.08, 'triangle');
        this.playNote(out, pitch, time + step * 3, step * length * 0.7, 0.028, 'square');
      }
    }

    if (inBar === 0) {
      chord.forEach(name => this.playNote(out, NOTES[name] / 2, time, step * 15.5, 0.035, 'triangle'));
    }
    // The shimmer: chord tones running up and back, an octave higher.
    if (drive > 0 ? beat % 2 === 0 : beat % 4 === 2) {
      const run = [0, 1, 2, 1];
      const tone = NOTES[chord[run[Math.floor(beat / 2) % 4]]];
      this.playNote(out, tone * 2, time, step * 1.7, drive === 2 ? 0.035 : 0.028, 'triangle', undefined, true);
    }

    const root = NOTES[section.bass[bar]];
    if (drive === 0) {
      if (inBar === 0) this.playNote(out, root, time, step * 14, 0.16, 'sine');
    } else if (inBar === 0 || inBar === 6 || inBar === 8 || (inBar === 14 && drive === 2)) {
      this.playNote(out, root, time, step * (inBar === 0 ? 5 : 2), 0.15, 'triangle');
    }

    if (drive === 1) {
      if (inBar === 0) this.playDrum(out, time, 'kick', true);
      if (inBar % 8 === 4) this.playDrum(out, time, 'hihat', true);
    } else if (drive === 2) {
      if (inBar === 0 || inBar === 6 || inBar === 8) this.playDrum(out, time, 'kick', true);
      if (inBar === 4 || inBar === 12) this.playDrum(out, time, 'snare', true);
      if (inBar % 2 === 0) this.playDrum(out, time, 'hihat', true);
    }
  }

  private playBeat(out: AudioNode, time: number, beatDuration: number): void {
    if (this.currentMood === 'menu') {
      this.playTheme(out, time, beatDuration);
      return;
    }
    const songData = this.getSongData();
    const sectionKey = songData.sections[this.currentSection % songData.sections.length];

    const melody = (songData.melodies as Record<string, string[]>)[sectionKey];
    const bass = (songData.bass as Record<string, string[]>)[sectionKey];
    const chords = (songData.chords as Record<string, string[][]>)[sectionKey];
    const beat = this.currentSectionBeat;

    const melodyNote = melody?.[beat];
    if (melodyNote && NOTES[melodyNote]) {
      const wave: OscillatorType = this.currentFaction === 'china' ? 'sine'
        : this.currentFaction === 'russia' ? 'sawtooth' : 'triangle';
      this.playNote(out, NOTES[melodyNote], time, beatDuration * 0.85, 0.15, wave);
    }

    // Bass every 2 beats
    if (beat % 2 === 0 && bass) {
      const bassNote = bass[beat % bass.length];
      if (bassNote && NOTES[bassNote]) this.playNote(out, NOTES[bassNote], time, beatDuration * 1.5, 0.18, 'sine');
    }

    // Chord arpeggio at the start of each bar
    if (beat % 16 === 0 && chords) {
      const chord = chords[Math.floor(beat / 16) % chords.length];
      if (chord) this.playArpeggio(out, chord, time, beatDuration * 3, 0.08);
    }

    if (this.currentMood === 'combat') {
      if (beat % 4 === 0) this.playDrum(out, time, 'kick', false);
      if (beat % 4 === 2) this.playDrum(out, time, 'snare', false);
      if (beat % 2 === 1) this.playDrum(out, time, 'hihat', true);
    } else if (this.currentMood === 'crisis') {
      if (beat === 0 || beat === 32) this.playDrum(out, time, 'kick', false);
      if (beat === 16 || beat === 48) this.playDrum(out, time, 'snare', true);
    } else if (this.currentMood === 'tense') {
      if (beat === 0) this.playDrum(out, time, 'kick', true);
      if (beat === 48) this.playDrum(out, time, 'hihat', true);
    } else {
      if (beat === 0) this.playDrum(out, time, 'kick', true);
      if (beat === 32) this.playDrum(out, time, 'hihat', true);
    }
  }

  /**
   * The layers of strength, on top of whatever the match song plays. Each level keeps the ones below it, and all of
   * them follow the chords of the bar, so they can come and go without the song noticing.
   */
  private playLayers(out: AudioNode, time: number, step: number, level: Intensity, beat: number): void {
    const song = this.getSongData();
    const key = song.sections[this.currentSection % song.sections.length];
    const bars = (song.chords as Record<string, string[][]>)[key];
    const chord = bars?.[Math.floor(beat / BEATS_PER_BAR) % bars.length];
    if (!chord) return;
    const inBar = beat % BEATS_PER_BAR;
    const root = NOTES[chord[0]];

    // One: a pulse under the song.
    if (inBar % 4 === 0) this.playNote(out, root / 2, time, step * 2, 0.07, 'triangle');
    if (inBar % 4 === 2) this.playDrum(out, time, 'hihat', true);
    if (level < 2) return;

    // Two: chord tones running above it, and a drum that leans forward.
    if (inBar % 2 === 0) {
      const run = [0, 1, 2, 1];
      this.playNote(out, NOTES[chord[run[(inBar / 2) % 4]]] * 2, time, step * 1.6, 0.03, 'square');
    }
    if (inBar === 0 || inBar === 8 || inBar === 11) this.playDrum(out, time, 'kick', true);
    if (inBar === 12) this.playDrum(out, time, 'snare', true);
    if (level < 3) return;

    // Three, the last turns only: a clock, a bell on every bar and a heart that beats twice.
    if (inBar % 4 === 0) this.playNote(out, inBar % 8 === 0 ? 1318.51 : 987.77, time, step * 0.6, 0.045, 'square', undefined, true);
    if (inBar === 0) {
      this.playNote(out, root * 2, time, step * 12, 0.075, 'sine', undefined, true);
      this.playNote(out, root * 3, time, step * 9, 0.035, 'sine', undefined, true);
    }
    if (inBar === 0 || inBar === 3) this.playNote(out, 73, time, step * 1.8, 0.2, 'sine', 41, true);
    // Every fourth bar climbs into the next.
    if (beat % (BEATS_PER_BAR * 4) >= BEATS_PER_BAR * 4 - 4) this.playNote(out, root * (1 + (inBar - 12) * 0.25), time, step * 0.9, 0.07, 'sawtooth');
  }

  private advance(beats: number): void {
    const total = this.currentSectionBeat + beats;
    this.currentSection += Math.floor(total / BEATS_PER_SECTION);
    this.currentSectionBeat = total % BEATS_PER_SECTION;
  }

  private scheduleAhead(): void {
    quietly(() => {
      const context = this.audioContext;
      if (!context || !this.isPlaying || !this.musicBus || !this.isRunning()) return;

      const now = context.currentTime;
      const beatDuration = 60 / this.bpm / 4;

      // After a long pause, skip the missed beats rather than playing them all at once.
      if (this.scheduledTime < now) {
        const missed = Math.ceil((now - this.scheduledTime) / beatDuration);
        this.advance(missed);
        this.scheduledTime += missed * beatDuration;
        // Nobody heard the bar lines that went by.
        this.intensity = this.nextIntensity;
      }

      const silent = this.musicLevel() === 0;
      while (this.scheduledTime < now + LOOKAHEAD) {
        if (this.currentSectionBeat % BEATS_PER_BAR === 0) this.intensity = this.nextIntensity;
        if (!silent) {
          this.playBeat(this.musicBus, this.scheduledTime, beatDuration);
          const inMatch = this.currentMood !== 'menu' && this.currentMood !== 'victory' && this.currentMood !== 'defeat';
          if (inMatch && this.intensity > 0) this.playLayers(this.musicBus, this.scheduledTime, beatDuration, this.intensity, this.currentSectionBeat);
        }
        this.scheduledTime += beatDuration;
        this.advance(1);
      }
    }, undefined);
  }

  public start(): void {
    quietly(() => {
      this.wanted = true;
      if (!this.initAudio() || !this.audioContext || !this.musicGain) return;
      this.wanted = false;
      this.resume();
      if (this.isPlaying) return;

      this.musicBus = this.newBus();
      this.isPlaying = true;
      this.scheduledTime = Math.max(0, this.audioContext.currentTime);
      this.currentSection = 0;
      this.currentSectionBeat = 0;
      this.intensity = this.nextIntensity;
      this.scheduleInterval = setInterval(() => this.scheduleAhead(), TICK_MS);
      this.scheduleAhead();
      this.notify();
    }, undefined);
  }

  private newBus(): GainNode | null {
    if (!this.audioContext || !this.musicGain) return null;
    const bus = this.audioContext.createGain();
    bus.connect(this.musicGain);
    return bus;
  }

  /** Fades a bus out and lets go of it, with every note still waiting on it. */
  private retire(bus: GainNode | null, seconds: number): void {
    const context = this.audioContext;
    if (!bus || !context) return;
    const now = Math.max(0, context.currentTime);
    bus.gain.setValueAtTime(1, now);
    bus.gain.linearRampToValueAtTime(0, now + seconds);
    setTimeout(() => quietly(() => bus.disconnect(), undefined), seconds * 1000 + 100);
  }

  /**
   * Plays a short written piece in place of the song, at the music volume. The song comes back after
   * the given number of seconds: from its beginning, or with `carryOn` from the bar it had reached.
   * Returns false when nothing can be heard yet.
   */
  public playCue(voices: readonly Voice[], seconds: number, carryOn = false): boolean {
    return quietly(() => {
      if (!this.isPlaying) this.start();
      if (!this.isPlaying || !this.audioContext || !this.isRunning()) return false;
      const now = Math.max(0, this.audioContext.currentTime);
      this.retire(this.cueBus, 0.2);
      this.retire(this.musicBus, 0.35);
      this.musicBus = this.newBus();
      const bus = this.newBus();
      this.cueBus = bus;
      if (!bus) return false;
      this.scheduledTime = now + Math.max(0, seconds);
      if (carryOn) {
        // The bar that was cut short is played again, so that the song never comes in on the wrong foot.
        this.currentSectionBeat -= this.currentSectionBeat % BEATS_PER_BAR;
      } else {
        this.currentSection = 0;
        this.currentSectionBeat = 0;
      }
      this.scheduleVoices(bus, voices, now, 1);
      return true;
    }, false);
  }

  /** Ends a cue early, or lets go of one that has finished. The song starts as it fades. */
  public stopCue(fade = 0.4): void {
    quietly(() => {
      if (!this.cueBus || !this.audioContext) return;
      this.retire(this.cueBus, fade);
      this.cueBus = null;
      this.scheduledTime = Math.min(this.scheduledTime, Math.max(0, this.audioContext.currentTime) + fade * 0.5);
    }, undefined);
  }

  /**
   * Fades out whatever is playing, song and cue alike, and begins the song of the current mood from its start.
   * For leaving one screen for another. Does nothing while no music is playing.
   */
  public restart(fade = 0.6): void {
    quietly(() => {
      if (!this.isPlaying || !this.audioContext) return;
      this.retire(this.cueBus, fade);
      this.cueBus = null;
      this.retire(this.musicBus, fade);
      this.musicBus = this.newBus();
      this.scheduledTime = Math.max(0, this.audioContext.currentTime) + fade * 0.7;
      this.currentSection = 0;
      this.currentSectionBeat = 0;
    }, undefined);
  }

  public stop(): void {
    this.wanted = false;
    quietly(() => {
      if (this.scheduleInterval !== null) {
        clearInterval(this.scheduleInterval);
        this.scheduleInterval = null;
      }
      const wasPlaying = this.isPlaying;
      this.isPlaying = false;
      const bus = this.musicBus;
      this.musicBus = null;
      const cue = this.cueBus;
      this.cueBus = null;
      if (wasPlaying) this.notify();
      bus?.disconnect();
      cue?.disconnect();
    }, undefined);
  }

  public setMood(mood: TensionMood): void {
    // The title theme has a beginning, so it always starts there.
    if (mood === 'menu' && this.currentMood !== 'menu') {
      this.currentSection = 0;
      this.currentSectionBeat = 0;
    }
    this.currentMood = mood;
    switch (mood) {
      case 'peaceful': this.bpm = 85; break;
      case 'tense': this.bpm = 95; break;
      case 'crisis': this.bpm = 115; break;
      case 'combat': this.bpm = 135; break;
      case 'menu': this.bpm = 92; break;
      case 'victory': this.bpm = 110; break;
      case 'defeat': this.bpm = 60; break;
    }
  }

  /** How strong the match song is. It changes at the next bar line; the song itself goes on where it was. */
  public setIntensity(level: Intensity): void {
    this.nextIntensity = level === 1 || level === 2 || level === 3 ? level : 0;
  }

  public setFaction(faction: string): void {
    quietly(() => {
      const style = faction.toLowerCase() as FactionStyle;
      this.currentFaction = Object.prototype.hasOwnProperty.call(FACTION_SONGS, style) ? style : 'neutral';
    }, undefined);
  }

  /** Music volume 0-1 for this visit. The saved setting takes over again when the player changes it. */
  public setVolume(volume: number): void {
    this.volumeOverride = clamp01(volume);
    this.applyGains();
  }

  public isActive(): boolean {
    return this.isPlaying;
  }

  /** True only when music can actually be heard. */
  public isAudible(): boolean {
    return quietly(() => this.isPlaying && this.isRunning() && this.musicLevel() > 0, false);
  }

  public static tensionToMood(tensionLevel: string): TensionMood {
    switch (tensionLevel) {
      case 'cooperation': return 'peaceful';
      case 'competition': return 'peaceful';
      case 'confrontation': return 'tense';
      case 'crisis': return 'crisis';
      case 'conflict': return 'combat';
      default: return 'peaceful';
    }
  }

  private scheduleVoices(out: AudioNode, voices: readonly Voice[], from: number, volumeScale: number): void {
    for (const v of voices) {
      const vol = v.vol * volumeScale;
      if (v.wave === 'noise') this.playNoise(out, from + v.at, v.dur, vol, v.filter ?? 'bandpass', v.freq, v.to);
      else this.playNote(out, v.freq, from + v.at, v.dur, vol, v.wave ?? 'triangle', v.to, v.ring);
    }
  }

  /**
   * Plays effect voices now. They are dropped, never queued, while sound is muted or the
   * browser has not allowed it yet. Returns whether anything was scheduled.
   */
  public playVoices(voices: readonly Voice[], volumeScale = 1): boolean {
    return quietly(() => {
      const settings = getSettings();
      if (settings.muted || settings.sfxVolume <= 0) return false;
      if (!this.initAudio() || !this.audioContext || !this.sfxGain) return false;
      if (!this.isRunning()) {
        this.resume();
        return false;
      }
      const now = Math.max(0, this.audioContext.currentTime);
      this.scheduleVoices(this.sfxGain, voices, now, volumeScale);
      return true;
    }, false);
  }

  /**
   * Plays the noises of a scene at the effects volume, like playVoices, but they can be taken back: the returned
   * function fades out whatever has not sounded yet.
   */
  public playScene(voices: readonly Voice[]): (fade?: number) => void {
    return quietly((): ((fade?: number) => void) => {
      const settings = getSettings();
      if (settings.muted || settings.sfxVolume <= 0 || !this.initAudio() || !this.audioContext || !this.sfxGain) return () => undefined;
      if (!this.isRunning()) {
        this.resume();
        return () => undefined;
      }
      const bus = this.audioContext.createGain();
      bus.connect(this.sfxGain);
      this.scheduleVoices(bus, voices, Math.max(0, this.audioContext.currentTime), 1);
      let over = false;
      return (fade = 0.15) => {
        if (over) return;
        over = true;
        quietly(() => this.retire(bus, fade), undefined);
      };
    }, () => undefined);
  }

  public playSfx(type: SfxName): void {
    this.playVoices(SFX[type] ?? []);
  }
}

// Singleton
let engineInstance: ChiptuneEngine | null = null;

export const getChiptuneEngine = (): ChiptuneEngine => {
  if (!engineInstance) {
    engineInstance = new ChiptuneEngine();
  }
  return engineInstance;
};

export default ChiptuneEngine;
