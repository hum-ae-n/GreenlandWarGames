import type { EndType } from '../../game/events';

/** The length of a beat in seconds, and the shots in beats. Pictures, words and music all follow it. */
interface Plan {
  beat: number;
  shots: readonly number[];
}

export const PLANS: Record<EndType, Plan> = {
  hegemonic: { beat: 0.6, shots: [6, 12] },
  economic: { beat: 0.5, shots: [6, 16] },
  diplomatic: { beat: 0.66, shots: [6, 10] },
  military: { beat: 0.5, shots: [8, 14] },
  scientific: { beat: 0.7, shots: [5, 10] },
  nobel_peace: { beat: 0.6, shots: [6, 12] },
  points: { beat: 0.5, shots: [4, 14, 8] },
  nuclear_apocalypse: { beat: 1, shots: [3, 3, 6] },
  regime_collapse: { beat: 0.75, shots: [4, 10] },
  total_defeat: { beat: 0.75, shots: [5, 9] },
  climate_catastrophe: { beat: 0.8, shots: [4, 9] },
};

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
