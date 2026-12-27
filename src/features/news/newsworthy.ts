import { FACTIONS } from '../../data/factions';
import { READINESS_ORDER } from '../../game/drama';
import type { GameEvt } from '../../game/events';
import type { FactionId } from '../../types/game';
import { counterStep } from './counter';
import type { NewsKind } from './templates';
import { isAnswer, ultimatumStep } from './ultimatum';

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
    case 'space':
      return true;
    case 'policy':
      return evt.data.actionId === 'propose_treaty' && evt.data.accepted;
    case 'deal':
      return evt.data.status === 'signed';
    case 'world':
      return evt.data.eventId !== 'nuclear_cost';
    case 'environment':
      return true;
    // Nobody builds an Arch of Early Triumph and keeps it to himself.
    case 'zone_action':
      return evt.data.actionId === 'landmark';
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
      return evt.data.actionId === 'blockade' || evt.data.actionId === 'landmark' ? evt.data.actionId : null;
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
      // An ultimatum that was paid or called is told by the retreat, or by the attack. A plain no is news of its own.
      return evt.data.status !== 'taken' || (isAnswer(evt) && !ultimatumStep(evt)) ? null : 'venture';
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
  monument: 88, landmark: 55, vote: 86, prize: 76, campaign: 47, contest: 58, project: 36, anger: 37, praise: 31, venture: 28, award: 24, weather: 22, build: 18,
};

/** These happen a few times in a match at most and change its rules, so they lead the page. */
const FRONT_PAGE = ['act_2', 'act_3', 'pact_formed', 'pact_broken', 'route_nsr', 'route_nwp', 'route_pole', 'final_countdown'];

/** How big a story is. Depends on nothing but the event, so the order of a page never changes. */
export const newsWeight = (evt: GameEvt, kind: NewsKind, player: FactionId): number =>
  WEIGHT[kind]
  + (evt.kind === 'world' && FRONT_PAGE.includes(evt.data.eventId) ? 30 : 0)
  + (ultimatumStep(evt) || counterStep(evt, player) ? 14 : 0)
  + (evt.importance - 1) * 4
  + (kind === 'goal' && evt.kind === 'goal' && evt.data.needed - evt.data.held === 1 ? 25 : 0)
  + (evt.actor === player || evt.target === player ? 6 : 0);

/** The name a newsroom would use. */
export const newsName = (id: FactionId | 'world' | null | undefined): string =>
  !id || id === 'world' ? 'The Arctic' : id === 'indigenous' ? 'Indigenous Council' : FACTIONS[id].shortName;
