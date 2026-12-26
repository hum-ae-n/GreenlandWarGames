// What a headline may mention, read from the event. Only the press needs it, so it comes with the headlines.
import { ACHIEVEMENTS, READINESS_NAMES } from '../../game/drama';
import type { GameEvt } from '../../game/events';
import { grandProjectName } from '../../game/goals';
import { LANDMARKS } from '../../game/landmarks';
import { UNIT_SPECS } from '../../game/military';
import { TECH_TREE } from '../../game/technology';
import { endName } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { counterRival, counterStep } from './counter';
import { newsName } from './newsworthy';
import { offerSubject } from './offers';
import type { NewsKind } from './templates';
import { senderOf, ultimatumStep } from './ultimatum';

/** What the other newsrooms call the world events that have headlines of their own. */
const WORLD_TOPICS: Record<string, string> = {
  act_2: 'the second act of the race',
  act_3: 'the final act of the race',
  pact_formed: 'the pact against the leader',
  pact_broken: 'the end of the pact',
  route_nsr: 'the ice-free Northern Sea Route',
  route_nwp: 'the ice-free Northwest Passage',
  route_pole: 'the shortcut over the North Pole',
  tap_closed: 'the last gas tap',
  ships_in_ice: 'the four ships in the ice',
  lease_sale: 'the auction nobody came to',
  sanctions_waiver: 'the sanctions and their exemption',
  warship_price: 'the price of the warships',
  eastbound_convoy: 'the convoy that went east',
  pipeline_toast: 'the pipeline without a price',
  night_map: 'the map posted at night',
  peace_prize: 'the peace prize',
  council_chair: "the Council's new chair",
  greenland_mine: 'the mine without a hole',
  china_investment: 'the timetable for the ice',
  greenland_referendum: 'the small print of independence',
  emergency_session: 'the emergency session',
  treaty_misread: 'the comma in the treaty',
};

export interface Facts {
  who: string;
  target: string;
  zone: string;
  what: string;
  result: string;
  how: string;
  crews: string;
  topic: string;
}

/** An opening names its building in the title, so that the paper of an old turn can be set again. */
const landmarkNamed = (title: string): string | undefined => LANDMARKS.find(l => title.includes(l.name))?.name;

const afterColon = (text: string): string => text.slice(text.indexOf(': ') + (text.includes(': ') ? 2 : 0));

/** Everything a headline may mention, read from the event. */
export const factsOf = (evt: GameEvt, kind: NewsKind, zoneName: string | undefined, player: FactionId): Facts => {
  const zone = zoneName ?? 'the High Arctic';
  const who = newsName(evt.kind === 'tension' ? player : evt.actor);
  const target = newsName(evt.kind === 'tension' ? evt.data.with : evt.target);
  const base: Facts = { who, target, zone, what: evt.title, result: '', how: '', crews: '', topic: 'the news from the north' };
  switch (evt.kind) {
    case 'claim': return { ...base, topic: `the claim on ${zone}` };
    case 'capture': return { ...base, topic: evt.data.peaceful ? `the vote in ${zone}` : `the fall of ${zone}` };
    case 'support': return { ...base, result: `${Math.round(evt.data.support)} of 100`, topic: `the campaign in ${zone}` };
    case 'battle': {
      const won = evt.data.success;
      return {
        ...base,
        result: won ? 'breaks through' : 'is driven back',
        how: won ? 'and gets through' : 'and is driven back',
        crews: won ? 'press home the attack' : 'come home with heads held high',
        topic: `the fighting at ${zone}`,
      };
    }
    case 'policy': return { ...base, topic: `the pact between ${who} and ${target}` };
    case 'deal': return { ...base, what: evt.data.dealName, topic: `the ${evt.data.dealName}` };
    case 'sanction': return { ...base, what: evt.data.sanctionName.split(' against ')[0].toLowerCase(), topic: `the sanctions on ${target}` };
    case 'zone_action': {
      const building = evt.data.actionId === 'landmark' && landmarkNamed(evt.title);
      if (building) return { ...base, what: building, topic: `the ${building}` };
      return { ...base, topic: `the blockade of ${zone}` };
    }
    case 'threat': return { ...base, who: newsName(evt.data.by), target: newsName(evt.target ?? player),
      topic: ultimatumStep(evt) ? `the ultimatum from ${newsName(evt.data.by)}` : `the build-up near ${zone}` };
    case 'crisis': return { ...base, topic: `the emergency known as "${evt.title}"` };
    case 'crisis_resolved': return { ...base, what: evt.title.split(': ')[0], topic: `the way ${who} handled the crisis` };
    case 'discovery': return { ...base, topic: `the find in ${zone}` };
    case 'environment': return { ...base, what: evt.data.name, topic: `the weather up north` };
    case 'world': {
      if (counterStep(evt, player)) {
        // Whichever side the event is written from, {who} is the one in the way.
        const rival = newsName(counterRival(evt, player));
        return { ...base, who: rival, target: newsName(player), topic: `the trouble between ${rival} and ${newsName(player)}` };
      }
      return evt.data.eventId === 'ambition_declared'
      // "The USA declares its ambition: Arctic Hegemony"
      ? { ...base, what: afterColon(evt.title), topic: `the ambition of ${who}` }
      : { ...base, topic: ultimatumStep(evt) ? `the ultimatum from ${who}` : evt.data.eventId === 'final_countdown' ? `the countdown for ${who}` : WORLD_TOPICS[evt.data.eventId] ?? `today's top story` };
    }
    case 'tension': return { ...base, what: evt.data.to, topic: `the mood between ${who} and ${target}` };
    case 'nuclear': {
      const level = READINESS_NAMES[evt.data.to];
      return { ...base, what: level, topic: kind === 'alert' ? `the new alert level, ${level}` : `the step down to ${level}` };
    }
    case 'goal': return { ...base, what: endName(evt.data.endType), topic: `the rise of ${who}` };
    case 'research': {
      const name = TECH_TREE[evt.data.techId]?.name ?? afterColon(evt.title);
      return { ...base, what: name, topic: `the work on ${name}` };
    }
    case 'build': {
      const name = UNIT_SPECS[evt.data.unitType]?.name ?? 'new forces';
      return { ...base, what: name, topic: `the build-up in ${zone}` };
    }
    case 'achievement': {
      const name = ACHIEVEMENTS[evt.data.achievementId]?.name ?? afterColon(evt.title);
      return { ...base, what: name, topic: `the honours for ${who}` };
    }
    case 'opportunity': {
      const topic = offerSubject(evt.title);
      const sender = senderOf(evt.title);
      if (sender) return { ...base, target: sender, what: topic, topic: `the answer to ${sender}` };
      // In the middle of a sentence: "What does a passage without ice mean for Canada?"
      return { ...base, what: topic, topic: topic.replace(/^(An?|The) /, article => article.toLowerCase()) };
    }
    case 'project': {
      const what = grandProjectName(evt.data.projectId);
      return { ...base, what, result: `${evt.data.paid} of ${evt.data.stages} stages`, topic: `the ${what}` };
    }
    case 'flashpoint': return { ...base, topic: `the contest for ${zone}` };
    case 'reaction': return { ...base, target: newsName(evt.target ?? player), topic: `the mood between ${who} and ${target}` };
    case 'end': return { ...base, topic: 'the end of the race for the Arctic' };
    default: return base;
  }
};
