import type { FactionId } from '../../types/game';

/** One beat at 96 a minute. Every cut falls on a beat, and the music is written on the same grid. */
export const BEAT = 0.625;

/** Over the ice, the player's own waters, and whoever got there first. */
export type ShotKind = 'flight' | 'stakes' | 'rival';

export interface Shot {
  kind: ShotKind;
  /** Seconds from the start. */
  from: number;
  to: number;
  /** Whose waters, and whose colour, when somebody speaks. */
  rival?: FactionId;
}

/** Who greets whom. The loudest neighbour, as ever. */
export const hostOf = (faction: FactionId): FactionId => (faction === 'russia' || faction === 'china' ? 'usa' : 'russia');

/** The scene as a list of shots, end to end: 7.5 seconds in full, 3.75 in short. It ends on the greeting. */
export const shotsFor = (faction: FactionId, length: 'full' | 'short', host: FactionId = hostOf(faction)): Shot[] => {
  const beats: [ShotKind, number][] = length === 'full' ? [['flight', 4], ['stakes', 4], ['rival', 4]] : [['stakes', 2], ['rival', 4]];
  let at = 0;
  return beats.map(([kind, count]) => {
    const from = at * BEAT;
    at += count;
    return { kind, from, to: at * BEAT, ...(kind === 'rival' && { rival: host }) };
  });
};

export const lengthOf = (shots: readonly Shot[]): number => shots[shots.length - 1].to;
