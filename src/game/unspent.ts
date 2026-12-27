// What a player who still has actions left would regret tomorrow. End turn asks about it, and a match that stands still is told of it.
import type { FactionId, GameState } from '../types/game';
import { checkPolicy } from './actions';
import { priceOf } from './finishLine';
import { grandProjectName } from './goals';
import { checkFunding, grandProjectViews } from './grandProjects';
import { landmarkSites } from './landmarks';
import { RULES, apOf } from './rules';
import { checkLaunch, nextLaunch } from './space';
import { campaignOptions, campaignsAgainst, checkAnswer, voteOutlook } from './support';
import { claimableZones } from './threats';
import { zonePoints } from './victory';
import { checkZoneAction } from './zoneActions';

export interface Unspent {
  kind: 'answer' | 'vote' | 'claim' | 'project' | 'landmark' | 'space' | 'campaign';
  /** One short sentence on what is there to be had: "Kara Sea votes tonight, and you can still answer." */
  text: string;
  /** The order with its price: "Claim Kara Sea (25 influence)". */
  order: string;
  zoneId?: string;
}

const best = (state: GameState, ids: string[], me: FactionId): string | undefined =>
  [...ids].sort((a, b) => zonePoints(state.zones[b], me) - zonePoints(state.zones[a], me))[0];

/** Orders that can be given and paid for right now, the dearest to miss first. Support that needs more than one order is last, and is no reason to stop anybody. */
export const unspentOrders = (state: GameState): Unspent[] => {
  const me = state.playerFaction;
  if (state.outcome || apOf(state, me) <= 0) return [];
  const name = (id: string): string => state.zones[id].name;
  const found: Unspent[] = [];
  const add = (kind: Unspent['kind'], text: string, order: string, price: string, zoneId?: string): void => {
    found.push({ kind, text, order: price ? `${order} (${price})` : order, ...(zoneId ? { zoneId } : {}) });
  };

  for (const c of campaignsAgainst(state, me)) {
    const look = voteOutlook(state, c);
    const check = checkAnswer(state, me, c.zoneId);
    if (look.voteTurn <= state.turn && look.canStop && check.ok) add('answer', `${name(c.zoneId)} votes tonight, and you can still answer.`, `Answer in ${name(c.zoneId)}`, priceOf(check.cost), c.zoneId);
  }
  const options = campaignOptions(state, me).filter(o => o.check.ok);
  const last = options.find(o => o.orders === 1 && o.voteTurn <= state.turn);
  if (last) add('vote', `One more order wins ${name(last.zoneId)} tonight.`, `Win support in ${name(last.zoneId)}`, priceOf(last.check.cost), last.zoneId);
  const free = best(state, claimableZones(state, me).filter(id => checkZoneAction(state, me, 'claim', id).ok), me);
  if (free) add('claim', `${name(free)} is free, and you can pay for it.`, `Claim ${name(free)}`, priceOf(checkZoneAction(state, me, 'claim', free).cost), free);
  const project = grandProjectViews(state).find(({ info, state: p, yours }) => !p.owner && yours === info.stages - 1 && checkFunding(state, me, info.id).ok);
  if (project) add('project', `One payment finishes the ${grandProjectName(project.info.id)}.`, `Finish the ${grandProjectName(project.info.id)}`, '');
  const site = landmarkSites(state, me).find(id => checkZoneAction(state, me, 'landmark', id).ok);
  if (site) add('landmark', 'You can pay for a landmark. It is worth points.', `Build a landmark in ${name(site)}`, priceOf(checkZoneAction(state, me, 'landmark', site).cost), site);
  const launch = checkLaunch(state, me);
  if (launch.ok) add('space', 'You can pay for a launch. It is worth points.', `Launch the ${nextLaunch(state, me)!.name.toLowerCase()}`, priceOf(launch.cost));
  const [soonest] = options.filter(o => o !== last).sort((a, b) => a.orders - b.orders);
  if (soonest) add('campaign', `${name(soonest.zoneId)} could be won over.`, `Win support in ${name(soonest.zoneId)}`, priceOf(soonest.check.cost), soonest.zoneId);
  return found;
};

/** The best thing to do with money that finds no room, with its price: points first. Null when nothing dear enough can be ordered now. */
export const bestUse = (state: GameState): string | null => {
  const [dear] = unspentOrders(state).filter(({ kind }) => kind === 'project' || kind === 'landmark' || kind === 'space');
  if (dear) return dear.order;
  const port = checkPolicy(state, state.playerFaction, 'shipping_investment');
  return port.ok ? `Build port facilities (${priceOf(port.cost)})` : null;
};

/** Below this a loss is not worth a word. */
const WORTH_A_WORD = 10;

/** Economy that ends the turn without a place to go, by what the last turn brought in. 0 when that is next to nothing. */
export const moneyLost = (state: GameState): number => {
  const over = Math.round(state.factions[state.playerFaction].resources.economicOutput + (state.track?.income[state.playerFaction] ?? 0) - RULES.economyCap);
  return !state.outcome && over >= WORTH_A_WORD ? over : 0;
};

/** The one thing worth asking about before the turn ends, or null. A landmark and a rocket can wait, unless the treasury is full and the money runs over. */
export const regretOf = (state: GameState): Unspent | null => unspentOrders(state).find(({ kind }) => kind !== 'campaign'
  && ((kind !== 'landmark' && kind !== 'space') || state.factions[state.playerFaction].resources.economicOutput >= RULES.economyCap)) ?? null;
