import type { LeaderId } from '../../components/PixelArt';
import { scenarioInfo, turnsIn } from '../../data/scenarios';
import type { ScenarioId } from '../../data/scenarios';
import { START_YEAR } from '../../game/calendar';
import type { FactionId } from '../../types/game';
import { FACTION_VISUALS } from '../../ui/factionVisuals';
import { hostOf } from './timeline';

// Never more than twelve words on the screen at once, the name of whoever speaks included. Tested.

/** The film plays before a new match, so its date is the first turn's, or that of the scenario. */
const WHEN = `summer ${START_YEAR}`;

export interface Words {
  /** Where the flight begins, and when. */
  place: string;
  flight: string;
  /** The heart of it, in two short lines. The short scene has time for the first. */
  stakes: [string, string];
}

const WORDS: Partial<Record<FactionId, Words>> = {
  usa: {
    place: `Alaska, ${WHEN}`,
    flight: 'The ice is leaving without notice.',
    stakes: ['A great fleet.', 'Three zones of parking.'],
  },
  russia: {
    place: `Murmansk, ${WHEN}`,
    flight: 'Every thaw uncovers more coast.',
    stakes: ['Everyone wants what you hold.', 'Including the view.'],
  },
  china: {
    place: `The Bering Strait, ${WHEN}`,
    flight: 'A shorter road melts into view.',
    stakes: ['Not one zone.', 'A very good chequebook.'],
  },
  eu: {
    place: `The Norwegian Sea, ${WHEN}`,
    flight: 'What melts here drips at home.',
    stakes: ['No zones. Many friends.', 'Twenty-seven opinions.'],
  },
};

export const wordsFor = (faction: FactionId, scenario?: ScenarioId): Words => {
  const usual = WORDS[faction] ?? WORDS.usa!;
  const info = scenarioInfo(scenario);
  if (!info) return usual;
  return {
    place: usual.place.replace(WHEN, `${info.startTurn % 2 === 1 ? 'summer' : 'winter'} ${info.startYear}`),
    flight: `${info.before.title}.`,
    stakes: [`${info.name}.`, `${turnsIn(info)} turns, three orders, no second draft.`],
  };
};

/** What the player is greeted with, by the power the player leads. At most ten words. */
export const RIVAL_LINES: Partial<Record<FactionId, readonly string[]>> = {
  usa: ['America has come north. We kept the ice cold.', 'Welcome. Mind the step. It is our step.'],
  russia: ['Big coast, Russia. Very big. I have a marker.', 'You have the ice. I have the ideas.'],
  china: ['Near-Arctic? By that rule I am near-tall.', 'Long walk from the beach. Nice shoes, though.'],
  eu: ['Twenty-seven coats, no zones. We shall be very polite.', 'Tell me when you all agree on north.'],
};

const SCENARIO_LINES: Record<ScenarioId, string> = {
  january_2026: 'Thank you for the tariffs. We have framed them.',
  winter_convoy: 'Our containers admire your ice. Week two. Very scenic.',
  purely_scientific: 'Four science ships. Tremendous telescopes. One has a runway.',
  twenty_seven_jumpers: 'You are leaving the gas. It will miss you.',
};

const HOMES: Partial<Record<LeaderId, FactionId>> = { frederiksen: 'denmark', xi: 'china', trump: 'usa', putin: 'russia' };

export interface Greeting {
  leader: LeaderId;
  /** The power whose waters stand behind the speaker. */
  host: FactionId;
  line: string;
}

/** Who speaks in the last shot, and what. A scenario has a host and a line of its own. `turn` picks among the lines. */
export const greetingOf = (faction: FactionId, scenario?: ScenarioId, turn = 0): Greeting => {
  const info = scenarioInfo(scenario);
  if (info) return { leader: info.greeting.leader, host: HOMES[info.greeting.leader] ?? hostOf(faction), line: SCENARIO_LINES[info.id] };
  const host = hostOf(faction);
  const lines = RIVAL_LINES[faction] ?? RIVAL_LINES.usa!;
  return { leader: FACTION_VISUALS[host].leader!, host, line: lines[turn % lines.length] };
};
