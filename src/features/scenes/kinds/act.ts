import { ACTS } from '../../../game/acts';
import { makeActPicture } from '../../acts/picture';
import { chord, gust, hiss, horn, thud, tone, tune } from '../sounds';
import type { SceneDef } from '../types';

/** The curtain between two parts of a match: the picture of the act, its name, and the new rule in one line. */
export const act: SceneDef<'act'> = {
  length: 4.5,
  still: 3.1,
  words: ({ act: number }) => ({
    tag: ACTS[number].label, head: ACTS[number].title, icon: number === 2 ? 'project' : 'contest',
    line: number === 2 ? 'Free project stage every turn. Suspicious.' : 'Contests pay double. So do regrets.',
  }),
  picture: ({ act: number }, { flashes }) => makeActPicture(number, flashes),
  sound: ({ act: number }) => (number === 2 ? {
    // Rivets in eighths and a tune that rolls its sleeves up
    music: [
      ...tune(82.41, [[0, 12, 0.4], [0.5, 19, 0.4], [1, 24, 0.4], [1.5, 19, 0.2], [1.75, 21, 0.2], [2, 24, 0.9], [3, 28, 0.4], [3.5, 26, 0.4], [4, 24, 0.7]], 0.07, 'square'),
      ...chord(0, 82.41, [0, 12, 16], 2), ...chord(2, 82.41, [5, 17, 21], 1), ...chord(3, 82.41, [7, 14, 19], 1), ...chord(4, 82.41, [0, 12, 16, 19], 0.8),
    ],
    noises: [...[0.5, 1, 1.5, 1.75, 2.5, 3, 3.5].flatMap(at => [hiss(at, 0.05, 0.14, 2800), tone(at, 330, 0.06, 0.06, 'square')]), ...thud(0, 0.26), ...horn(2, 1.1, 0.06, 116.5)],
  } : {
    music: [
      ...tune(65.41, [[0, 12, 0.9], [1, 15, 0.4], [1.5, 14, 0.4], [2, 12, 0.9], [3, 20, 0.4], [3.5, 19, 0.9]], 0.06, 'sawtooth'),
      ...chord(0, 65.41, [0, 12, 15], 2), ...chord(2, 65.41, [-4, 8, 15], 1), ...chord(3, 65.41, [-5, 7, 11], 1.5),
    ],
    noises: [...[0, 1, 1.5, 2, 3, 3.5].flatMap(at => thud(at, 0.24)), gust(0, 4.4, 0.08, 200, 900), ...horn(1, 1.3, 0.06, 87.3), ...horn(2.4, 1.5, 0.05, 82.4)],
  }),
};
