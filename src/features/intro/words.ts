import { scenarioInfo, turnsIn } from '../../data/scenarios';
import type { ScenarioId } from '../../data/scenarios';
import { START_YEAR } from '../../game/calendar';
import type { FactionId } from '../../types/game';

/** The film plays before a new match, so its date is the first turn's, or that of the scenario. */
const WHEN = `summer ${START_YEAR}`;

export interface Words {
  /** Where the flight begins, and when. */
  place: string;
  flight: string;
  /** The heart of it, in two short lines. */
  stakes: [string, string];
}

const WORDS: Partial<Record<FactionId, Words>> = {
  usa: {
    place: `Alaska, ${WHEN}`,
    flight: 'The ice that guarded the north is breaking up.',
    stakes: ['A great fleet, and three zones to sail it from.', 'Take the rest before somebody else does.'],
  },
  russia: {
    place: `Murmansk, ${WHEN}`,
    flight: 'Every thaw uncovers more of a very long coast.',
    stakes: ['Everyone wants what you already hold.', 'Keep it, and the pole is yours.'],
  },
  china: {
    place: `The Bering Strait, ${WHEN}`,
    flight: 'A shorter road to every market is coming out of the ice.',
    stakes: ['You start without a single zone.', 'Buy, befriend or bargain your way in.'],
  },
  eu: {
    place: `The Norwegian Sea, ${WHEN}`,
    flight: 'What melts up here is felt in every harbour at home.',
    stakes: ['No zones, but the best name in the room.', 'Turn good will into a place on the map.'],
  },
};

export const wordsFor = (faction: FactionId, scenario?: ScenarioId): Words => {
  const usual = WORDS[faction] ?? WORDS.usa!;
  const info = scenarioInfo(scenario);
  if (!info) return usual;
  return {
    place: usual.place.replace(WHEN, `${info.startTurn % 2 === 1 ? 'summer' : 'winter'} ${info.startYear}`),
    flight: `${info.before.title}.`,
    stakes: [`${info.name}.`, `${turnsIn(info)} turns, three orders, and no second draft.`],
  };
};

/** What each rival is after, for the moment its leader is on screen. */
export const RIVAL_LINES: Partial<Record<FactionId, string>> = {
  usa: 'Few zones, a large fleet, and a taste for more.',
  russia: 'Holds more of the Arctic than anyone.',
  china: 'Owns no shore. Has the money to change that.',
  eu: 'Owns no shore. Has a great many friends.',
};
