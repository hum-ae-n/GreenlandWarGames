// Everything the space panel says. Facts about the real programmes: docs/v3/GEOPOLITICS.md, section 1.8. The rest is satire of the programmes.
import { SPACE, reachOfTier } from '../../game/orbit';
import type { FactionId } from '../../types/game';

export interface ProgrammeWords {
  name: string;
  /** Short and funny. */
  line: string;
  /** What this power does better than the others. */
  own: string;
  /** What the real one is, in a sentence or two. */
  about: string;
}

export const PROGRAMMES: Partial<Record<FactionId, ProgrammeWords>> = {
  usa: {
    name: 'Starlink and Starshield',
    line: 'Global coverage, subject to weather and one man\'s mood.',
    own: `Launches cost ${Math.round((1 - SPACE.own.usa.launch) * 100)}% less. The rockets come back for more.`,
    about: 'A private company flies the largest constellation ever built, and a separate one for the military.',
  },
  russia: {
    name: 'Rassvet and Sfera',
    line: 'Rassvet means dawn. Near the Pole that can take six months.',
    own: 'Jamming costs half. Practice makes perfect.',
    about: 'Sfera is the state\'s plan, Rassvet the network that Bureau 1440 has begun to launch. Two Arktika-M satellites already watch the ice.',
  },
  china: {
    name: 'Guowang and Qianfan',
    line: 'Two rival networks, so that the state can win twice.',
    own: 'A launch every turn. The others need a turn in between.',
    about: 'Two constellations of more than ten thousand satellites each are planned. A few hundred of each are up.',
  },
  eu: {
    name: 'IRIS², Galileo and Copernicus',
    line: 'An acronym with an exponent. The budget has one too.',
    own: 'Free coverage for others costs half. It is a public service, with a form.',
    about: 'Galileo finds the way and Copernicus watches the ice. IRIS² is to connect them all, and is officially due from 2029.',
  },
};

const RINGS = ['', 'The Pole and all around it', 'Two zones out from the Pole', 'Three zones out from the Pole', 'The whole Arctic'];

export interface TierWords { name: string; covers: string; gives: string }

/** One line for each tier: what it covers, and what is new with it. */
export const TIER_WORDS: readonly TierWords[] = SPACE.tiers.map(({ name }, i) => ({
  name, covers: RINGS[reachOfTier(i + 1)],
  gives: [
    'see every force there', `+${SPACE.aim.power}% battle power there`, `+${SPACE.route.yield}% from extraction and tolls there`, `jams last ${SPACE.sturdy.turns} turn, not ${SPACE.jam.turns}`,
  ][i],
}));

/** Behind "More". */
export const RULES_TEXT: readonly string[] = [
  'Every orbit over the Arctic crosses at the Pole. Coverage begins there, and each launch widens it.',
  `Your satellites help only where they work. From the ${SPACE.tiers[SPACE.aim.tier - 1].name.toLowerCase()} on, covert orders are also found out half as often.`,
  `A jammer blinds one rival over a zone and its neighbours for ${SPACE.jam.turns} turns. A launch of the victim ends it at once.`,
  `A country with your free coverage is worth ${SPACE.offer.points} points, ${SPACE.offer.legitimacy} legitimacy a turn while it has a signal, and +${SPACE.offer.treaty} on the odds of a treaty. Whoever has a higher tier can take it over, and so can anybody while the signal is jammed.`,
];
