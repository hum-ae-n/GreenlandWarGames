// The four scenarios: words and numbers for the title, the career and the match. The rules that start and judge them are in
// game/scenarios.ts. The title screen loads this file, so it may import nothing but types.
//
// What is real comes from docs/v3/GEOPOLITICS.md, and the numbers in brackets are the facts there. The rest is invented, and says so by being silly.
import type { LeaderId } from '../components/PixelArt';
import type { DifficultyId } from '../game/difficulty';
import type { FactionId } from '../types/game';

export type ScenarioId = string;

export interface ScenarioInfo {
  id: ScenarioId;
  name: string;
  faction: FactionId;
  difficulty: DifficultyId;
  /** The first turn that is played. The match ends when every other match does, after turn 20. */
  startTurn: number;
  /** The year of that first turn. */
  startYear: number;
  /** At most 60 words. */
  brief: string;
  /** Three orders from above, as the player reads them. */
  orders: readonly string[];
  /** Said by a leader as the match opens. Invented. */
  greeting: { leader: LeaderId; text: string };
  /** What was in the news on the day before: the front page and the briefing begin with it. */
  before: { title: string; text: string };
}

/** The last turn of every match. The title must not load the rules; tests/scenarios compares the two. */
const LAST_TURN = 20;

export const SCENARIOS: readonly ScenarioInfo[] = [
  {
    // Facts: G1, G2, G3.
    id: 'january_2026', name: 'January 2026', faction: 'usa', difficulty: 'diplomat', startTurn: 14, startYear: 2026,
    brief: 'Washington has announced tariffs on eight European countries that disagree with it about an island. The eight used to need three weeks to agree on lunch. '
      + 'Today they agreed on you, before lunch. You have seven turns to win back your friends, preferably without telling the President that they were gone.',
    orders: [
      'End with tension with Greenland at 43 or less',
      'End with a new treaty in force with somebody you have annoyed: Greenland, Norway, Canada, the EU or NATO',
      'Finish first',
    ],
    greeting: {
      leader: 'frederiksen',
      text: 'Thank you for the tariffs. We have framed them. In return we are sending a map of Greenland, with the owner written on the back in large, friendly letters.',
    },
    before: {
      title: 'Eight countries are surprised by a tariff, and by each other',
      text: 'It concerns an island that is not for sale. The invoice has been sent all the same, in eight languages.',
    },
  },
  {
    // The fact behind it: S3, four ships adrift there in December 2026. The year 2032, and everything in it, is invented.
    id: 'winter_convoy', name: 'The Winter Convoy', faction: 'russia', difficulty: 'diplomat', startTurn: 12, startYear: 2032,
    brief: 'It is winter 2032, and four cargo ships are stuck in the East Siberian Sea. Again. The icebreaker went to help somebody else, and the rest are in dock, at a ceremony, or both. '
      + 'You have two that float. The ministry speaks of a safe drift zone. China has politely asked whether the zone delivers.',
    orders: [
      'Never lose the East Siberian Sea or the Northern Sea Route East: the ships are in one and leave by the other',
      'Have 8 icebreakers by the end of turn 17',
      'Finish first',
    ],
    greeting: {
      leader: 'xi',
      text: 'Our containers are admiring your ice. It is their second week. We value patience very highly, and we have begun to charge for it.',
    },
    before: {
      title: 'Four ships reach safe drift zone, says owner of the ice',
      text: 'The crews are well and have finished the biscuits. A plan exists, and is also drifting.',
    },
  },
  {
    // Facts behind the joke: S13, S5. The year and everything in it are invented.
    id: 'purely_scientific', name: 'Purely Scientific', faction: 'china', difficulty: 'diplomat', startTurn: 11, startYear: 2031,
    brief: 'It is 2031, and your four research ships have made a remarkable discovery: three zones, now yours. The coast guard that follows them has asked what is being researched. '
      + 'So has your ministry of science, which hears of it for the first time. Ten turns remain to win the Arctic and, if there is time, to publish something.',
    orders: [
      'Know 6 technologies by the end of turn 18, so that there is something to publish',
      'Win 2 zones by a vote. The survey ships will do the survey',
      'Finish first',
    ],
    greeting: {
      leader: 'trump',
      text: 'Four ships, all science. Tremendous telescopes. One of them has a runway. I asked my scientist, and he says he would like one too.',
    },
    before: {
      title: 'Fourth research ship arrives to research the other three',
      text: 'The expedition reports strong currents, thin ice and three new addresses. The findings are being translated into flags.',
    },
  },
  {
    // Facts: E1, E2, N3.
    id: 'twenty_seven_jumpers', name: 'Twenty-Seven Jumpers', faction: 'eu', difficulty: 'diplomat', startTurn: 13, startYear: 2027,
    brief: 'This autumn the EU turns off Russian pipeline gas, by law, with a ribbon. That leaves one summer to find another way to stay warm. '
      + 'The Commission has a strategy, a sub-strategy and a jumper for each member state. It has no zone in the Arctic. The jumpers are all one size, after a compromise.',
    orders: [
      'End with 4 treaties in force that you signed yourself',
      'Earn 65 economy on the last turn, to pay for heating',
      'Finish first',
    ],
    greeting: {
      leader: 'putin',
      text: 'You are leaving the gas. The gas is not angry. It will be here, under the ground, telling the oil about you.',
    },
    before: {
      title: 'Twenty-seven states agree on a jumper, but not on the sleeves',
      text: 'The last summer of pipeline gas has begun. A ribbon has been ordered for the tap. The scissors are out to tender.',
    },
  },
];

export const scenarioInfo = (id: ScenarioId | undefined): ScenarioInfo | undefined => SCENARIOS.find(s => s.id === id);

export const turnsIn = ({ startTurn }: ScenarioInfo): number => LAST_TURN - startTurn + 1;

/** "8 turns, from summer 2027". */
export const scenarioLength = (info: ScenarioInfo): string =>
  `${turnsIn(info)} turns, from ${info.startTurn % 2 === 1 ? 'summer' : 'winter'} ${info.startYear}`;

/** What NewMatch needs to start one. */
export const scenarioMatch = ({ id, faction, difficulty }: ScenarioInfo): {
  faction: FactionId; difficulty: DifficultyId; guided: boolean; scenario: ScenarioId;
} => ({ faction, difficulty, guided: false, scenario: id });
