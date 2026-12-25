import type { FactionId } from '../../types/game';
import { PLAYABLE_FACTIONS } from '../../data/factions';

/** One beat at 96 a minute. Every cut falls on a beat, and the music is written on the same grid. */
export const BEAT = 0.625;

export type ShotKind = 'flight' | 'rival' | 'stakes' | 'map';

export interface Shot {
  kind: ShotKind;
  /** Seconds from the start. */
  from: number;
  to: number;
  rival?: FactionId;
}

const order = (faction: FactionId): FactionId[] => {
  // The strongest neighbour comes last, just before the player's own picture.
  const turn: Partial<Record<FactionId, FactionId[]>> = {
    usa: ['eu', 'china', 'russia'],
    russia: ['eu', 'china', 'usa'],
    china: ['eu', 'usa', 'russia'],
    eu: ['china', 'usa', 'russia'],
  };
  return turn[faction] ?? PLAYABLE_FACTIONS.filter(id => id !== faction);
};

/** The scene as a list of shots, end to end. */
export const shotsFor = (faction: FactionId, length: 'full' | 'short'): Shot[] => {
  const beats: [ShotKind, number, FactionId?][] = length === 'full'
    ? [['flight', 8], ...order(faction).map((id): [ShotKind, number, FactionId] => ['rival', 3, id]), ['stakes', 7], ['map', 5]]
    : [['stakes', 4], ['map', 3]];
  let at = 0;
  return beats.map(([kind, count, rival]) => {
    const from = at * BEAT;
    at += count;
    return { kind, from, to: at * BEAT, ...(rival && { rival }) };
  });
};

export const lengthOf = (shots: readonly Shot[]): number => shots[shots.length - 1].to;
