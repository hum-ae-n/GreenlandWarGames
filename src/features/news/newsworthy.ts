import { FACTIONS } from '../../data/factions';
import { ACHIEVEMENTS, READINESS_NAMES, READINESS_ORDER } from '../../game/drama';
import type { GameEvt } from '../../game/events';
import { grandProjectName } from '../../game/goals';
import { UNIT_SPECS } from '../../game/military';
import { TECH_TREE } from '../../game/technology';
import { endName } from '../../game/victory';
import type { FactionId } from '../../types/game';
import { offerSubject } from './offers';
import type { NewsKind } from './templates';

const COVERT_POLICIES = ['influence_campaign', 'intelligence_gathering'];
const RISING = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

/** A covert act nobody traced, so it is never pinned on a rival. An exposed one is recorded as not accepted. */
export const isUntraced = (evt: GameEvt): boolean =>
  evt.kind === 'policy' && COVERT_POLICIES.includes(evt.data.actionId) && evt.data.accepted;

export type Owners = Record<string, FactionId | null | undefined>;

/** The event was done to the player or in one of the player's zones, so the player knows about it. */
export const touches = (evt: GameEvt, player: FactionId, owners: Owners): boolean =>
  evt.target === player || (!!evt.zoneId && owners[evt.zoneId] === player);

/**
 * True when the whole Arctic would hear of an event, wherever it happened: ground changing hands, battles, signed
 * agreements, sanctions, grand projects, contests, and what the world itself does. Forces built or moved, digging in and spying stay private.
 */
export const isPublic = (evt: GameEvt): boolean => {
  switch (evt.kind) {
    case 'claim':
    case 'capture':
    case 'battle':
    case 'sanction':
    case 'crisis':
    case 'crisis_resolved':
    case 'tension':
    case 'nuclear':
    case 'goal':
    case 'end':
    case 'project':
    case 'flashpoint':
    case 'support':
      return true;
    case 'policy':
      return evt.data.actionId === 'propose_treaty' && evt.data.accepted;
    case 'deal':
      return evt.data.status === 'signed';
    case 'world':
      return evt.data.eventId !== 'nuclear_cost';
    case 'environment':
      return true;
    default:
      return false;
  }
};

/** What the player may be told about a rival's act: it is public, or it was aimed at them and not covert. */
export const mayReport = (evt: GameEvt, player: FactionId, owners: Owners): boolean => {
  if (evt.scope !== 'rival') return true;
  if (evt.kind === 'intel' || isUntraced(evt)) return false;
  return isPublic(evt) || touches(evt, player, owners);
};

/** Which kind of story an event makes, or null when no newsroom would print it. */
export const newsKindOf = (evt: GameEvt, player: FactionId, owners: Owners): NewsKind | null => {
  if (!mayReport(evt, player, owners)) return null;
  switch (evt.kind) {
    case 'capture':
      return evt.data.peaceful ? 'vote' : 'capture';
    case 'support':
      // The result is told by the zone changing hands.
      return evt.data.status === 'started' || evt.data.status === 'grew' ? 'campaign' : null;
    case 'claim':
    case 'battle':
    case 'crisis':
    case 'discovery':
    case 'goal':
    case 'end':
      return evt.kind;
    case 'policy':
      return evt.data.actionId === 'propose_treaty' && evt.data.accepted ? 'treaty' : null;
    case 'deal':
      return evt.data.status === 'signed' ? 'deal' : null;
    case 'sanction':
      return evt.data.status === 'imposed' ? 'sanction' : null;
    case 'zone_action':
      return evt.data.actionId === 'blockade' ? 'blockade' : null;
    case 'threat':
      return 'threat';
    case 'crisis_resolved':
      return 'answer';
    case 'environment':
      return 'weather';
    case 'world':
      // A step towards an ambition is bookkeeping. The front page had the ambition itself.
      return isPublic(evt) && evt.data.eventId !== 'ambition_step' ? 'world' : null;
    case 'tension':
      return RISING.indexOf(evt.data.to) > RISING.indexOf(evt.data.from) ? 'worse' : 'better';
    case 'nuclear': {
      const step = READINESS_ORDER.indexOf(evt.data.to) - READINESS_ORDER.indexOf(evt.data.from);
      return step === 0 ? null : step > 0 ? 'alert' : 'relief';
    }
    case 'research':
      return evt.data.status === 'completed' ? 'research' : null;
    case 'build':
      return 'build';
    case 'achievement':
      return 'award';
    case 'opportunity':
      return evt.data.status === 'taken' ? 'venture' : null;
    case 'project':
      // Losing the race is told by whoever won it, and a finished one that changes hands by the capture.
      if (evt.data.status === 'finished') return evt.target ? null : 'monument';
      return evt.data.status === 'lost' ? null : 'project';
    case 'flashpoint':
      return evt.data.status === 'opened' ? 'contest' : evt.data.status === 'settled' && evt.data.winner ? 'prize' : null;
    case 'reaction':
      return evt.data.mood === 'angry' ? 'anger' : 'praise';
    default:
      return null;
  }
};

const WEIGHT: Record<NewsKind, number> = {
  end: 100, capture: 90, battle: 80, alert: 72, crisis: 70, claim: 60, threat: 56, sanction: 50, goal: 49, world: 48,
  discovery: 46, treaty: 45, deal: 44, blockade: 43, worse: 42, answer: 40, relief: 39, better: 34, research: 30,
  monument: 88, vote: 86, prize: 76, campaign: 47, contest: 58, project: 36, anger: 37, praise: 31, venture: 28, award: 24, weather: 22, build: 18,
};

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

/** These happen a few times in a match at most and change its rules, so they lead the page. */
const FRONT_PAGE = ['act_2', 'act_3', 'pact_formed', 'pact_broken', 'route_nsr', 'route_nwp', 'route_pole', 'final_countdown'];

/** How big a story is. Depends on nothing but the event, so the order of a page never changes. */
export const newsWeight = (evt: GameEvt, kind: NewsKind, player: FactionId): number =>
  WEIGHT[kind]
  + (evt.kind === 'world' && FRONT_PAGE.includes(evt.data.eventId) ? 30 : 0)
  + (evt.importance - 1) * 4
  + (kind === 'goal' && evt.kind === 'goal' && evt.data.needed - evt.data.held === 1 ? 25 : 0)
  + (evt.actor === player || evt.target === player ? 6 : 0);

/** The name a newsroom would use. */
export const newsName = (id: FactionId | 'world' | null | undefined): string =>
  !id || id === 'world' ? 'The Arctic' : id === 'indigenous' ? 'Indigenous Council' : FACTIONS[id].shortName;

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
    case 'sanction': return { ...base, what: evt.data.sanctionName.toLowerCase(), topic: `the sanctions on ${target}` };
    case 'zone_action': return { ...base, topic: `the blockade of ${zone}` };
    case 'threat': return { ...base, who: newsName(evt.data.by), target: newsName(evt.target ?? player), topic: `the build-up near ${zone}` };
    case 'crisis': return { ...base, topic: `the emergency known as "${evt.title}"` };
    case 'crisis_resolved': return { ...base, what: evt.title.split(': ')[0], topic: `the way ${who} handled the crisis` };
    case 'discovery': return { ...base, topic: `the find in ${zone}` };
    case 'environment': return { ...base, what: evt.data.name, topic: `the weather up north` };
    case 'world': return evt.data.eventId === 'ambition_declared'
      // "The USA declares its ambition: Arctic Hegemony"
      ? { ...base, what: afterColon(evt.title), topic: `the ambition of ${who}` }
      : { ...base, topic: evt.data.eventId === 'final_countdown' ? `the countdown for ${who}` : WORLD_TOPICS[evt.data.eventId] ?? `today's top story` };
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
