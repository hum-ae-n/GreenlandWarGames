import type { EndType } from '../../game/events';

/** The length of a beat in seconds, and the shots in beats. Pictures, words and music all follow it. */
interface Plan {
  beat: number;
  shots: readonly number[];
  /** Beats of the written piece that are left out, from and to, so that eight seconds still end on the last chord. */
  cut?: readonly (readonly [from: number, to: number])[];
}

/** No ending keeps the player from the result for longer than eight seconds. */
export const PLANS: Record<EndType, Plan> = {
  hegemonic: { beat: 0.57, shots: [6, 8], cut: [[8, 12]] },
  economic: { beat: 0.5, shots: [6, 10], cut: [[10, 16]] },
  diplomatic: { beat: 0.6, shots: [6, 7], cut: [[9, 12]] },
  military: { beat: 0.5, shots: [6, 10], cut: [[4, 6], [12, 16]] },
  scientific: { beat: 0.72, shots: [5, 6], cut: [[8, 12]] },
  nobel_peace: { beat: 0.57, shots: [6, 8], cut: [[8, 12]] },
  points: { beat: 0.47, shots: [3, 8, 6], cut: [[0, 1], [8, 14], [20, 22]] },
  nuclear_apocalypse: { beat: 1, shots: [3, 2, 3] },
  regime_collapse: { beat: 0.75, shots: [4, 6] },
  total_defeat: { beat: 0.78, shots: [4, 6] },
  climate_catastrophe: { beat: 0.8, shots: [3, 7] },
};

/** Where a beat of the written piece falls once the cuts are made. */
export const beatAfterCuts = (type: EndType, beat: number): number =>
  (PLANS[type].cut ?? []).reduce((at, [from, to]) => at - Math.max(0, Math.min(beat, to) - from), beat);

export interface Shot {
  /** Seconds from the start. */
  from: number;
  to: number;
}

export const shotsOf = (type: EndType): Shot[] => {
  const { beat, shots } = PLANS[type];
  let at = 0;
  return shots.map(count => {
    const from = at * beat;
    at += count;
    return { from, to: at * beat };
  });
};

export const lengthOf = (type: EndType): number => {
  const { beat, shots } = PLANS[type];
  return beat * shots.reduce((sum, n) => sum + n, 0);
};
