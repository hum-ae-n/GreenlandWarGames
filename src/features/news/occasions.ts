// What has happened that a leader would speak about: which leader, in which mood, and what to call it.
// Fetched with the leaders' lines. app/leaderLines.ts picks one of these and finds the words.
import {
  inFirstPerson, inThirdPerson, lower, spokenSanction, spokenZone, topicOf, withSpokenZone,
} from '../../app/leaderLines';
import type { LeaderId } from '../../components/PixelArt';
import type { GameEvt } from '../../game/events';
import { GRAND_PROJECTS } from '../../game/grandProjects';
import { landmarkIn, landmarkInfo, landmarksOf } from '../../game/landmarks';
import { getLeaderForFaction } from '../../game/leaders';
import { ambitionOf } from '../../game/rules';
import type { AmbitionId } from '../../game/rules';
import { MAJOR_POWERS, endName } from '../../game/victory';
import type { FactionId, GameState } from '../../types/game';
import type { Cause } from '../leaders/lines';
import { counterRival, counterStep } from './counter';

export interface Occasion {
  leader: LeaderId;
  cause: Cause;
  /** The thing the line names, as it is spoken. */
  x: string;
  about: string;
  /** The goal a rival wins with at the end of this turn. There are words for each. */
  wins?: AmbitionId;
}

/** Most deserving first. An answer to what the player did comes before all else. */
const RANK: Cause[] = [
  'delayed', 'countered', 'angry', 'pleased', 'won', 'lost', 'elected', 'outvoted', 'counters', 'torn', 'notice', 'quit', 'treaty', 'hit', 'hitting', 'raced', 'outraced',
  'prize', 'outprized', 'opens', 'outshone', 'closing', 'declares', 'expired', 'beaten', 'held', 'massing',
];

/** Paper and money are Copenhagen's business. */
const STATE_CAUSES: Cause[] = ['torn', 'quit', 'treaty', 'hit', 'hitting', 'notice', 'expired'];

/** "Energy Contract with Russia" is "energy contract"; a joint venture keeps the name of its zone. */
const spokenDeal = (name: string): string =>
  name.includes(' with ') ? name.split(' with ')[0].toLowerCase() : withSpokenZone(lower(name));

/** Everything in these events that a leader could speak about to the player. */
export const occasionsIn = (game: GameState, events: GameEvt[]): Occasion[] => {
  const me = game.playerFaction;
  const list: Occasion[] = [];
  const add = (faction: FactionId | 'world' | null | undefined, cause: Cause, x: string, about: string, zoneId?: string, wins?: AmbitionId): void => {
    const topic = STATE_CAUSES.includes(cause) ? 'state' : topicOf(zoneId);
    const leader = faction && faction !== 'world' && faction !== me ? getLeaderForFaction(faction, topic) : null;
    if (leader) list.push({ leader, cause, x, about, ...(wins ? { wins } : {}) });
  };
  const addZone = (faction: FactionId | null | undefined, cause: Cause, zoneId: string | undefined, about?: string): void => {
    const name = zoneId && game.zones[zoneId]?.name;
    if (name) add(faction, cause, spokenZone(name), about ?? name, zoneId);
  };
  /** The rival with the most to say about something the player won. */
  const runnerUp = (score: Partial<Record<FactionId, number>> = {}): FactionId =>
    MAJOR_POWERS.filter(f => f !== me).sort((a, b) =>
      (score[b] ?? 0) - (score[a] ?? 0) || game.factions[b].victoryPoints - game.factions[a].victoryPoints)[0];

  for (const evt of events) {
    const mine = evt.actor === me;
    // What rivals do to each other is their business: they talk to the player about the player.
    const between = mine || evt.target === me;
    const other = mine ? evt.target : evt.actor === 'world' ? undefined : evt.actor;
    switch (evt.kind) {
      case 'reaction': {
        // "You finished a grand project" can be said by its name.
        const built = evt.data.cause.includes('finished a grand project')
          && game.grandProjects?.find(p => p.owner === me && (p.finishedTurn ?? 0) >= evt.turn - 1);
        const project = built && GRAND_PROJECTS.find(p => p.id === built.id);
        if (project) add(evt.data.by, 'outraced', lower(project.name), project.name);
        else add(evt.data.by, evt.data.mood, inFirstPerson(evt.data.cause), inThirdPerson(evt.data.cause));
        break;
      }
      case 'capture':
        // A zone that voted was not conquered, and nobody talks about it as if it had been.
        if (mine) addZone(evt.data.previousOwner, evt.data.peaceful ? 'outvoted' : 'lost', evt.zoneId);
        else if (evt.data.previousOwner === me) addZone(other, evt.data.peaceful ? 'elected' : 'won', evt.zoneId);
        break;
      case 'battle':
        if (between && evt.data.operation === 'invasion' && !evt.data.success) addZone(other, mine ? 'held' : 'beaten', evt.data.zoneId);
        break;
      case 'deal':
        if (between && evt.data.status === 'cancelled')
          add(other, mine ? 'torn' : 'quit', spokenDeal(evt.data.dealName), evt.data.dealName);
        // Deals run out as well, but only a treaty was meant to be looked after. The world warns of an end, and does not mourn it.
        else if (mine && evt.data.status === 'expired' && evt.title.startsWith(`The ${evt.data.dealName} with `))
          add(other, 'expired', evt.data.dealName, evt.data.dealName);
        break;
      case 'policy': {
        // The treaty is named in the headline only.
        const treaty = evt.data.actionId === 'propose_treaty' && evt.data.accepted && / sign the (.+)$/.exec(evt.title)?.[1];
        if (between && treaty) add(other, 'treaty', treaty, treaty);
        const noticed = mine && evt.data.actionId === 'give_notice' && / gives notice on the (.+) with /.exec(evt.title)?.[1];
        if (noticed) add(other, 'notice', noticed, noticed);
        break;
      }
      case 'sanction':
        if (between && evt.data.status === 'imposed')
          add(other, mine ? 'hit' : 'hitting', spokenSanction(evt.data.sanctionName), evt.data.sanctionName);
        break;
      case 'project': {
        const project = GRAND_PROJECTS.find(p => p.id === evt.data.projectId);
        if (!project || evt.data.status !== 'finished') break;
        const paid = game.grandProjects?.find(p => p.id === project.id)?.paid;
        add(mine ? runnerUp(paid) : other, mine ? 'outraced' : 'raced', lower(project.name), project.name);
        break;
      }
      case 'flashpoint': {
        const { status, winner, flashpointId } = evt.data;
        if (status !== 'settled' || !winner) break;
        const point = game.flashpoints?.find(f => f.id === flashpointId);
        addZone(winner === me ? runnerUp(point?.score) : winner, winner === me ? 'outprized' : 'prize', evt.zoneId ?? point?.zoneId, point?.title);
        break;
      }
      case 'goal':
        if (!mine) add(other, 'closing', endName(evt.data.endType), endName(evt.data.endType), undefined,
          evt.data.needed - evt.data.held === 1 ? evt.data.endType as AmbitionId : undefined);
        break;
      case 'world': {
        // The goal is the ambition it declared. In a match without one there is nothing to name.
        const { eventId } = evt.data;
        const step = counterStep(evt, me);
        const goal = step && ambitionOf(game, me);
        if (goal) {
          // Getting its way speaks for itself. The rival has gone home to enjoy it.
          if (step !== 'ignored') add(counterRival(evt, me), step === 'raised' ? 'counters' : 'countered', endName(goal.id), endName(goal.id));
          break;
        }
        const about = eventId === 'ambition_declared' ? evt.actor : eventId === 'emergency_session' && mine ? evt.target : undefined;
        const aim = about && about !== 'world' && ambitionOf(game, about);
        if (aim) add(about, eventId === 'ambition_declared' ? 'declares' : 'delayed', endName(aim.id), endName(aim.id));
        break;
      }
      case 'zone_action': {
        const building = !mine && evt.data.actionId === 'landmark' && evt.zoneId && landmarkIn(game, evt.zoneId);
        if (building) add(other, 'opens', landmarkInfo(building.id).name, landmarkInfo(building.id).name);
        break;
      }
      case 'income': {
        // One of the player's own is talked about when the turn is over: on the spot it would be one more window for an order that has its scene.
        const own = mine && landmarksOf(game).find(l => l.by === me && l.turn === evt.turn);
        if (own) add(runnerUp(), 'outshone', landmarkInfo(own.id).name, landmarkInfo(own.id).name);
        break;
      }
      case 'threat':
        if (evt.target === me) addZone(evt.data.by, 'massing', evt.data.zoneId);
        break;
      default:
        break;
    }
  }
  // The last turn before somebody wins comes before all else.
  return list.sort((a, b) => Number(!!b.wins) - Number(!!a.wins) || RANK.indexOf(a.cause) - RANK.indexOf(b.cause));
};
