import type { Profile } from '../career/profile';

/** Looks for the map and how they are opened. None changes a rule: a win on paper is worth the same as any other. */
export type MapStyleId = 'usual' | 'chart' | 'night' | 'war';

export interface MapStyleInfo {
  id: MapStyleId;
  name: string;
  /** What to expect, in one line. */
  line: string;
  /** How it is opened, in one line. */
  how: string;
  goal: number;
  value(profile: Profile): number;
}

export const MAP_STYLES: readonly MapStyleInfo[] = [
  {
    id: 'usual', name: 'Broad daylight', line: 'The Arctic as it is, minus the parts nobody has agreed on.',
    how: 'Open from the start', goal: 0, value: () => 0,
  },
  {
    id: 'chart', name: 'Sea chart', line: 'Paper, ink, and the confidence of a man who never left the office.',
    how: 'Finish 1 match', goal: 1, value: p => p.played,
  },
  {
    id: 'night', name: 'Night pass', line: 'Seen from orbit. Every light is somebody who forgot to deny being there.',
    how: 'Win a match', goal: 1, value: p => p.won,
  },
  {
    id: 'war', name: 'War room', line: 'For people who say theatre when they mean water.',
    how: 'See 3 different endings', goal: 3, value: p => p.endings.length,
  },
];

/** The look a new player has, and the one that stands in for a look that is locked or unknown. */
export const mapStyleOpen = (profile: Profile, id: MapStyleId): boolean => {
  const info = MAP_STYLES.find(style => style.id === id);
  return info !== undefined && info.value(profile) >= info.goal;
};
