import { clamp } from '../map/util';
import { eventfulTurns } from './draw';
import type { MatchRecord } from './record';

export type Beat = {
  /** Seconds from the start. */
  from: number;
  to: number;
} & (
  | { kind: 'title' | 'result' }
  | { kind: 'turn' | 'turning'; index: number }
  | { kind: 'award'; award: number }
);

type Length = { kind: Beat['kind']; index?: number; award?: number; s: number };

/**
 * The film as a list of beats. 'film' is the whole recap: 20 to 40 seconds, less when only a few turns were played.
 * 'clip' is the video to save: 10 to 20 seconds, without the awards.
 */
export const scriptOf = (record: MatchRecord, kind: 'film' | 'clip'): Beat[] => {
  const film = kind === 'film';
  const n = record.turns.length - 1;
  const busy = new Map(eventfulTurns(record).map(e => [e.index, e]));
  const weights = Array.from({ length: n }, (_, k) => {
    const changes = busy.get(k + 1)?.changes ?? 0;
    return changes === 0 ? 0.62 : 1 + Math.min(4, changes) * 0.25;
  });
  // Few turns get more time each, but nobody waits three seconds for one zone.
  const room = film ? clamp(n * 1.7, 2.8, 13) : clamp(n * 1.2, 5, 11.5);
  const unit = room / weights.reduce((a, b) => a + b, 0);
  const lengths: Length[] = [{ kind: 'title', s: film ? 2.6 : 1.6 }];
  weights.forEach((w, k) => {
    const turning = busy.get(k + 1)?.turning ?? false;
    lengths.push(turning
      ? { kind: 'turning', index: k + 1, s: film ? 4.8 : 2.6 }
      : { kind: 'turn', index: k + 1, s: Math.min(w * unit, film ? 1.7 : 2.4) });
  });
  lengths.push({ kind: 'result', s: film ? 3.4 : 3 });
  if (film) record.awards.forEach((_, award) => lengths.push({ kind: 'award', award, s: 2.7 }));
  let at = 0;
  return lengths.map(({ s, ...rest }) => {
    const from = at;
    at += s;
    return { ...rest, from, to: at } as Beat;
  });
};

export const lengthOf = (beats: Beat[]): number => beats[beats.length - 1].to;

export const beatAt = (beats: Beat[], t: number): Beat => beats.find(b => t < b.to) ?? beats[beats.length - 1];

/** The pictures worth stopping at for a player who wants no motion. */
export const stillsOf = (beats: Beat[]): Beat[] => beats.filter(b => b.kind !== 'turn');
