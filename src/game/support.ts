// Winning over the people of a zone that a stronger great power holds. Ground changes hands by a vote, not by force.
// The player and the rivals use the same functions. Every number is in SUPPORT.
import { ZONES } from '../data/zones';
import type { FactionId, GameState } from '../types/game';
import { neighborsOf } from './adjacency';
import { affordable, joinList, refuse, shortName } from './commands/effects';
import { ventureIn } from './commands/projects';
import { emit } from './events';
import { banned } from './modifiers';
import { RULES, markUsed, onceKey, pay, wasUsed } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview } from './session';
import { setZoneController, updateTension } from './state';

export const SUPPORT = {
  /** At this much the zone votes when the turn ends. */
  needed: 100,
  /** One order. */
  gain: 35,
  cost: { ap: 1, ip: 20 } as ActionCost,
  /** A joint venture of the campaigner in the zone adds this every turn, with or without an order. */
  venture: 5,
  /** Lost in a turn without an order. */
  fade: 8,
  /** What one answer takes off every campaign in the zone. */
  answer: 15,
  answerCost: { ap: 1, ip: 15 } as ActionCost,
  /** Full turns between the first order and the vote. The holder sees the campaign during each of them. */
  warning: 2,
  /** Turns after a vote before the same zone can be asked again. */
  rest: 3,
  /** Raw tension with the holder for each order. */
  tension: 6,
  /** Garrison of a zone that has just changed sides. */
  militia: 8,
} as const;

/** One power winning over the people of a zone that another great power holds. */
export interface Campaign {
  zoneId: string;
  by: FactionId;
  /** The holder when it began. The campaign ends when the zone changes hands in any other way. */
  against: FactionId;
  /** 0-100. At 100 the zone votes when the turn ends. */
  support: number;
  startedTurn: number;
  lastTurn: number;
}

declare module '../types/game' {
  interface GameState {
    campaigns?: Campaign[];
    /** Zones each power has won by a vote. */
    votesWon?: Partial<Record<FactionId, number>>;
    /** The turn of the last vote in each zone. */
    lastVotes?: Record<string, number>;
  }
}

export interface CampaignOption {
  zoneId: string;
  against: FactionId;
  /** Support now. */
  support: number;
  /** What one more order adds. */
  gain: number;
  /** Orders still needed, this one included. */
  orders: number;
  /** The first turn whose end could bring the vote. */
  voteTurn: number;
  check: CommandPreview;
}

const GREAT_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

const isGreat = (faction: FactionId): boolean => GREAT_POWERS.includes(faction);

/** Names as they stand inside a sentence. */
const named = (state: GameState, faction: FactionId): string =>
  faction === 'usa' || faction === 'eu' ? `the ${shortName(state, faction)}` : shortName(state, faction);

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The old homeland of a power: territory, not sea, that it held when the match began. Its people never change sides.
 * That is Alaska for the USA and the Murmansk coast for Russia. China and the EU begin without one.
 */
export const isHeartland = (zoneId: string, faction: FactionId): boolean =>
  ZONES[zoneId]?.type === 'territorial' && ZONES[zoneId].controller === faction;

/** Every running campaign. All of them are public. */
export const openCampaigns = (state: GameState): Campaign[] => state.campaigns ?? [];

/** Campaigns aimed at this power's zones, most advanced first. */
export const campaignsAgainst = (state: GameState, faction: FactionId): Campaign[] =>
  openCampaigns(state).filter(c => c.against === faction).sort((a, b) => b.support - a.support);

/** Campaigns in one zone, most advanced first. */
export const campaignsIn = (state: GameState, zoneId: string): Campaign[] =>
  openCampaigns(state).filter(c => c.zoneId === zoneId).sort((a, b) => b.support - a.support);

export const campaignOf = (state: GameState, by: FactionId, zoneId: string): Campaign | undefined =>
  openCampaigns(state).find(c => c.by === by && c.zoneId === zoneId);

const pointsOf = (state: GameState, faction: FactionId): number => state.factions[faction].victoryPoints;

const behind = (state: GameState, by: FactionId, holder: FactionId): boolean => pointsOf(state, by) < pointsOf(state, holder);

/** What happens if the campaigner gives an order every turn from now on: how many it takes, and when the vote comes. */
const forecast = (state: GameState, by: FactionId, zoneId: string): { orders: number; voteTurn: number } => {
  const campaign = campaignOf(state, by, zoneId);
  const venture = ventureIn(state, by, zoneId) ? SUPPORT.venture : 0;
  const started = campaign?.startedTurn ?? state.turn;
  let support = campaign?.support ?? 0;
  let orders = 0;
  for (let turn = state.turn; ; turn++) {
    const given = turn === state.turn && campaign?.lastTurn === turn;
    if (!given && support < SUPPORT.needed) {
      support += SUPPORT.gain;
      orders++;
    }
    support += venture;
    if (support >= SUPPORT.needed && turn - started >= SUPPORT.warning) return { orders, voteTurn: turn };
  }
};

/** The first turn whose end could bring the vote, if nobody answers. */
export const earliestVote = (state: GameState, campaign: Campaign): number =>
  forecast(state, campaign.by, campaign.zoneId).voteTurn;

const inReach = (state: GameState, faction: FactionId, zoneId: string): boolean => {
  const near = [zoneId, ...neighborsOf(zoneId)];
  return near.some(id => state.zones[id]?.controller === faction)
    || state.militaryUnits.some(u => u.owner === faction && u.status !== 'destroyed' && near.includes(u.location))
    || !!ventureIn(state, faction, zoneId);
};

/** Why this power cannot win this zone over, whatever it pays. Null when it could. */
export const campaignProblem = (state: GameState, actor: FactionId, zoneId: string): string | null => {
  const zone = state.zones[zoneId];
  if (!zone) return 'Unknown zone.';
  const rule = banned(state, actor, 'campaign');
  if (rule) return rule;
  const holder = zone.controller;
  if (!isGreat(actor)) return 'Only the great powers can win over a zone.';
  if (!holder) return `Nobody holds ${zone.name}. Claim it instead.`;
  if (holder === actor) return `You already hold ${zone.name}.`;
  if (!isGreat(holder)) return `The people of ${zone.name} stand by ${named(state, holder)}. Only zones held by a great power can be won over.`;
  if (isHeartland(zoneId, holder)) return `${zone.name} is the homeland of ${named(state, holder)}. Its people will not change sides.`;
  if (!campaignOf(state, actor, zoneId) && !behind(state, actor, holder))
    return `Only a power that is behind can start to win a zone over. You have ${pointsOf(state, actor)} points, ${named(state, holder)} ${pointsOf(state, holder)}.`;
  const asked = state.lastVotes?.[zoneId];
  if (asked !== undefined && state.turn - asked <= SUPPORT.rest)
    return `${zone.name} has just voted. Its people can be asked again from turn ${asked + SUPPORT.rest + 1}.`;
  if (!inReach(state, actor, zoneId)) return 'You need a neighbouring zone, a unit in or next to this one, or a joint venture here.';
  if (forecast(state, actor, zoneId).voteTurn > RULES.maxTurns) return 'Too late: the vote could not come before the last turn ends.';
  return null;
};

const usedKey = (actor: FactionId, what: string, zoneId: string): string => onceKey(actor, what, zoneId);

export const checkCampaign = (state: GameState, actor: FactionId, zoneId: string): CommandPreview => {
  const problem = campaignProblem(state, actor, zoneId);
  if (problem) return refuse(SUPPORT.cost, problem);
  if (wasUsed(state, usedKey(actor, 'campaign', zoneId))) return refuse(SUPPORT.cost, 'Already done here this turn.');
  if ((campaignOf(state, actor, zoneId)?.support ?? 0) >= SUPPORT.needed) return refuse(SUPPORT.cost, 'Support is complete. The zone votes when the turn ends.');
  return affordable(state, actor, SUPPORT.cost);
};

/** Zones this power could campaign for now or once it can pay, best first: the most advanced, then the nearest to a vote. */
export const campaignOptions = (state: GameState, faction: FactionId): CampaignOption[] =>
  Object.values(state.zones)
    .filter(zone => campaignProblem(state, faction, zone.id) === null)
    .map((zone): CampaignOption => ({
      zoneId: zone.id, against: zone.controller!, support: campaignOf(state, faction, zone.id)?.support ?? 0,
      gain: SUPPORT.gain, ...forecast(state, faction, zone.id), check: checkCampaign(state, faction, zone.id),
    }))
    .sort((a, b) => b.support - a.support || a.orders - b.orders || worth(state, b.zoneId) - worth(state, a.zoneId) || a.zoneId.localeCompare(b.zoneId));

/** What the zone would bring in points. */
const worth = (state: GameState, zoneId: string): number => {
  const { resources: r, type } = state.zones[zoneId];
  return 10 + r.shipping * 2 + (r.oil + r.gas) * 1.5 + (type === 'chokepoint' ? 20 : 0);
};

/** 2 when the player is part of it, 1 for what others do to each other. */
const weightOf = (state: GameState, ...involved: FactionId[]): 1 | 2 => (involved.includes(state.playerFaction) ? 2 : 1);

const outOf = (support: number): string => `${Math.round(support)} of ${SUPPORT.needed}`;

/** "Support is 70 of 100. The zone could vote at the end of turn 7." */
const outlook = (state: GameState, campaign: Campaign): string => {
  const turn = earliestVote(state, campaign);
  return `Support is ${outOf(campaign.support)}. ${turn > RULES.maxTurns ? 'There is no time left for a vote'
    : turn === state.turn ? 'The zone votes when this turn ends' : `The zone could vote at the end of turn ${turn}`}.`;
};

/** Call checkCampaign first. The player and the rivals use the same one. */
export const runCampaign = (state: GameState, actor: FactionId, zoneId: string): void => {
  const zone = state.zones[zoneId];
  const against = zone.controller!;
  pay(state, actor, SUPPORT.cost);
  markUsed(state, usedKey(actor, 'campaign', zoneId));
  const known = campaignOf(state, actor, zoneId);
  const campaign: Campaign = known ?? { zoneId, by: actor, against, support: 0, startedTurn: state.turn, lastTurn: state.turn };
  if (!known) state.campaigns = [...openCampaigns(state), campaign];
  campaign.support = Math.min(SUPPORT.needed, campaign.support + SUPPORT.gain);
  campaign.lastTurn = state.turn;
  emit(state, {
    kind: 'support', actor, target: against, zoneId, importance: weightOf(state, actor, against),
    title: known ? `${shortName(state, actor)} gains support in ${zone.name}` : `${shortName(state, actor)} campaigns for support in ${zone.name}`,
    text: outlook(state, campaign),
    data: { status: known ? 'grew' : 'started', by: actor, against, support: campaign.support },
  });
  updateTension(state, actor, against, SUPPORT.tension);
};

/** Once support is complete the vote is certain. It opens again if the campaign stalls and support fades. */
const isOpenToAnswer = (campaign: Campaign): boolean => campaign.support < SUPPORT.needed;

/** The holder answers every campaign in one of its zones. */
export const checkAnswer = (state: GameState, actor: FactionId, zoneId: string): CommandPreview => {
  const cost = SUPPORT.answerCost;
  const zone = state.zones[zoneId];
  if (!zone) return refuse(cost, 'Unknown zone.');
  if (zone.controller !== actor) return refuse(cost, 'You can only answer in your own zones.');
  const open = campaignsIn(state, zoneId).filter(c => c.against === actor);
  const rule = banned(state, actor, 'answer_campaign');
  if (rule) return refuse(cost, rule);
  if (open.length === 0) return refuse(cost, 'Nobody is campaigning here.');
  if (!open.some(isOpenToAnswer)) return refuse(cost, 'Support is complete. It is too late to answer.');
  if (wasUsed(state, usedKey(actor, 'answer', zoneId))) return refuse(cost, 'Already done here this turn.');
  return affordable(state, actor, cost);
};

/** Call checkAnswer first. */
export const answerCampaigns = (state: GameState, actor: FactionId, zoneId: string): void => {
  pay(state, actor, SUPPORT.answerCost);
  markUsed(state, usedKey(actor, 'answer', zoneId));
  const met = campaignsIn(state, zoneId).filter(c => c.against === actor && isOpenToAnswer(c));
  met.forEach(c => { c.support = Math.max(0, c.support - SUPPORT.answer); });
  state.campaigns = openCampaigns(state).filter(c => c.support > 0);
  // The event names one of them: the player's own, or else the most advanced.
  const main = met.find(c => c.by === state.playerFaction) ?? met[0];
  const rows = met.map(c => `${named(state, c.by)} falls to ${Math.round(c.support)}`);
  emit(state, {
    kind: 'support', actor, target: main.by, zoneId, importance: weightOf(state, actor, ...met.map(c => c.by)),
    title: `${shortName(state, actor)} answers the campaign in ${state.zones[zoneId].name}`,
    text: `Support for ${joinList(rows)}.${met.every(c => c.support <= 0) ? ' The campaign is over.' : ''}`,
    data: { status: 'answered', by: main.by, against: actor, support: main.support },
  });
};

/** Takes support from every campaign against this power. Returns how many it hit. For orders that cost their own price. */
export const easeCampaigns = (state: GameState, holder: FactionId, amount: number): number => {
  const met = campaignsAgainst(state, holder).filter(c => c.support > 0);
  met.forEach(c => { c.support = Math.max(0, c.support - amount); });
  state.campaigns = openCampaigns(state).filter(c => c.support > 0);
  return met.length;
};

/** Tells the two sides that a campaign has come to nothing. */
const giveUp = (state: GameState, c: Campaign, why: string): void => {
  emit(state, {
    kind: 'support', actor: c.by, target: c.against, zoneId: c.zoneId, importance: 1,
    title: `${shortName(state, c.by)} loses its support in ${state.zones[c.zoneId].name}`,
    text: why, data: { status: 'faded', by: c.by, against: c.against, support: 0 },
  });
};

/** The zone changes sides. Nobody fires a shot, and the old garrison goes home. */
const changeHands = (state: GameState, c: Campaign): void => {
  const zone = state.zones[c.zoneId];
  const winner = named(state, c.by);
  setZoneController(state, c.zoneId, c.by);
  zone.militaryPresence[c.against] = 0;
  zone.militaryPresence[c.by] = Math.max(SUPPORT.militia, zone.militaryPresence[c.by] ?? 0);
  (state.votesWon ??= {})[c.by] = (state.votesWon[c.by] ?? 0) + 1;
  (state.lastVotes ??= {})[c.zoneId] = state.turn;
  const importance = [c.by, c.against].includes(state.playerFaction) ? 3 : 2;
  const shared = { actor: c.by, target: c.against, zoneId: c.zoneId, importance } as const;
  emit(state, {
    ...shared, kind: 'support',
    title: `${zone.name} votes for ${winner}`,
    text: `The count is in: ${outOf(c.support)}. ${capital(named(state, c.against))} accepts the result.`,
    data: { status: 'won', by: c.by, against: c.against, support: c.support },
  });
  emit(state, {
    ...shared, kind: 'capture',
    title: `${shortName(state, c.by)} wins the vote in ${zone.name}`,
    text: `Its people leave ${named(state, c.against)} for ${winner}. Nobody fired a shot, and the old garrison goes home.`,
    data: { previousOwner: c.against, peaceful: true },
  });
};

/**
 * Fades what was left alone and settles what has reached 100. Called by resolveTurn after rememberTurn.
 *
 * - A zone that changed hands in another way takes its campaigns with it: people who were asked to leave one flag now live under another.
 * - Being behind on points counts on the day a campaign begins. One that catches up with the holder may finish what it started, but starts nothing new.
 * - When two powers reach 100 in one zone together, the one that began first wins. If they began together, the one with fewer points does.
 */
export const stepCampaigns = (state: GameState): void => {
  const running: Campaign[] = [];
  for (const c of openCampaigns(state)) {
    const zone = state.zones[c.zoneId];
    if (!zone) continue;
    if (zone.controller !== c.against) {
      if (zone.controller !== c.by)
        giveUp(state, c, `${zone.controller ? capital(named(state, zone.controller)) : 'Nobody'} holds ${zone.name} now, so the campaign against ${named(state, c.against)} has no more point.`);
      continue;
    }
    const venture = ventureIn(state, c.by, c.zoneId) ? SUPPORT.venture : 0;
    c.support = Math.max(0, Math.min(SUPPORT.needed, c.support + venture - (c.lastTurn === state.turn ? 0 : SUPPORT.fade)));
    if (c.support > 0) running.push(c);
    else giveUp(state, c, 'Nobody kept the campaign going, and people have moved on.');
  }
  const ready = running
    .filter(c => c.support >= SUPPORT.needed && state.turn - c.startedTurn >= SUPPORT.warning)
    .sort((a, b) => a.startedTurn - b.startedTurn || pointsOf(state, a.by) - pointsOf(state, b.by) || a.by.localeCompare(b.by));
  const settled = new Set<string>();
  for (const c of ready) {
    if (settled.has(c.zoneId)) continue;
    settled.add(c.zoneId);
    changeHands(state, c);
    running.filter(other => other !== c && other.zoneId === c.zoneId)
      .forEach(other => giveUp(state, other, `${state.zones[c.zoneId].name} has chosen ${named(state, c.by)}.`));
  }
  state.campaigns = running.filter(c => !settled.has(c.zoneId));
};

/** "The zone votes when this turn ends", for a campaign as it stands. */
export const describeVote = (state: GameState, campaign: Campaign): string => {
  const turn = earliestVote(state, campaign);
  if (turn > RULES.maxTurns) return 'No time left for a vote';
  if (turn > state.turn) return `Vote on turn ${turn} at the earliest`;
  return campaign.support >= SUPPORT.needed ? 'The zone votes when this turn ends' : 'One more order, and the zone votes when this turn ends';
};

/** One line for a button: what an answer does now. */
export const describeAnswer = (state: GameState, actor: FactionId, zoneId: string): string => {
  const open = campaignsIn(state, zoneId).filter(c => c.against === actor && isOpenToAnswer(c));
  return joinList(open.map(c => `Support for ${named(state, c.by)} ${Math.round(c.support)} to ${Math.max(0, Math.round(c.support - SUPPORT.answer))}`));
};

/** One line for a button: what a campaign order does now. */
export const describeCampaign = (state: GameState, actor: FactionId, zoneId: string): string => {
  const { orders, voteTurn } = forecast(state, actor, zoneId);
  const now = Math.round(campaignOf(state, actor, zoneId)?.support ?? 0);
  const next = Math.min(SUPPORT.needed, now + SUPPORT.gain);
  return orders <= 1 && voteTurn === state.turn ? `Support ${now} to ${next}. The zone votes when this turn ends`
    : `Support ${now} to ${next}. ${orders} ${orders === 1 ? 'order' : 'orders'} needed, vote on turn ${voteTurn} at the earliest`;
};
