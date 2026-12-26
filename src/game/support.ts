// Winning over the people of a zone that a stronger great power holds. Ground changes hands by a vote, not by force.
// The player and the rivals use the same functions. Every number is in SUPPORT.
import { ZONES } from '../data/zones';
import type { FactionId, GameState } from '../types/game';
import { pactBonus } from './acts';
import { neighborsOf } from './adjacency';
import { exposedBonus } from './ambitions';
import { affordable, describeCost, joinList, refuse, shortName } from './commands/effects';
import { ventureIn } from './commands/projects';
import { emit } from './events';
import { isRush } from './ice';
import { landmarkStake } from './landmarks';
import { banned } from './modifiers';
import { RULES, apOf, keepBill, markUsed, onceKey, pay, promiseProblem, wasUsed, zonesTooMany } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview } from './session';
import { setZoneController, updateTension } from './state';

export const SUPPORT = {
  /** At this much the zone votes when the turn ends. */
  needed: 100,
  /** Support stops here until the vote can come, so the holder always has a last turn to answer in. */
  before: 95,
  /** One order. An underdog and a member of a pact against the holder bring more, see gainOf. */
  gain: 35,
  /** People like an underdog. An order brings this much more to a power with less than this share of the holder's points. */
  underdog: { gain: 15, below: 0.75 },
  cost: { ap: 1, ip: 15 } as ActionCost,
  /**
   * Economy that stands in for each point of influence a power lacks for a campaign or an answer. Influence always goes first.
   * China's Silk loan gives a point for 3 economy, and support on top. This has to stay above that, or nobody would sign one.
   */
  economyPerInfluence: 4,
  /** A sea route has just opened for good. In its zones any great power may start a campaign, also one that is ahead, and an order brings this much more. */
  rush: { gain: 10 },
  /** A joint venture of the campaigner in the zone adds this every turn, with or without an order. */
  venture: 5,
  /** Votes that one power can lose in a turn. The others that are ready keep their support and wait: there is one set of ballot boxes. */
  countsPerTurn: 1,
  /** Lost in a turn without an order. */
  fade: 8,
  /** What one answer takes off every campaign in the zone. It also keeps them from growing for a turn. */
  answer: 25,
  answerCost: { ap: 1, ip: 15 } as ActionCost,
  /** Each further answer in the same turn costs this much more influence. */
  answerStep: 10,
  /**
   * So does each answer this campaign has had before: the third time people hear the same speech, it needs a better band.
   * Money made holding on so easy that the map froze. This is what thaws it, and a holder who can pay still keeps its zone.
   */
  answerAgain: 15,
  /** So does each zone beyond those a power runs for free. A large realm has more people to please. */
  answerPerZone: 5,
  /** Full turns between the first order and the vote. The holder sees the campaign during each of them. */
  warning: 2,
  /** Turns after a vote before the zone can be asked again, and after answers have ended a campaign before the same power can. */
  rest: 1,
  /**
   * Overstretch. A great power with more than this many zones has one restless zone at a time, the one with its smallest garrison.
   * Anybody may campaign there, also a power that is ahead. An order brings `gain` more, and support grows by `drift` a turn by itself.
   */
  restless: { zones: RULES.realm.freeZones, gain: 15, drift: 5, turns: 4, fromTurn: 5 },
  /**
   * A foothold. A great power with this many zones or fewer needs no neighbour to campaign in the zones of whoever leads,
   * and support grows there by itself. One without any zone need not wait for that, and people are kinder still to it: two orders do.
   */
  foothold: { zones: 1, gain: 10, drift: 5, fromTurn: 5, landless: { gain: 10, fromTurn: 3 } },
  /**
   * Second ballot. Whoever comes second in a vote keeps this share of its support against the new holder. It rests as long as the zone does.
   */
  runnerUp: { share: 0.5, least: 10 },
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
  /** The last turn on which an answer keeps it from growing. */
  heldTurn?: number;
  /** How often it has been answered. */
  answers?: number;
}

declare module '../types/game' {
  interface GameState {
    campaigns?: Campaign[];
    /** Zones each power has won by a vote. */
    votesWon?: Partial<Record<FactionId, number>>;
    /** The turn of the last vote in each zone. */
    lastVotes?: Record<string, number>;
    /** The restless zone of each power that holds too many, and the last turn it stays so. */
    restless?: Partial<Record<FactionId, RestlessZone>>;
    /** The turn on which answers ended a campaign, by "power:zone". */
    turnedDown?: Record<string, number>;
    /** The turn from which a zone that walked out is open to its old holder again, by "power:zone". */
    doorsShut?: Record<string, number>;
  }
}

/** A zone that has noticed it is one of many. */
export interface RestlessZone {
  zoneId: string;
  sinceTurn: number;
  /** The last turn of it, unless somebody is campaigning there by then. */
  untilTurn: number;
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

export interface VoteOutlook {
  /** Support now. */
  support: number;
  /** The first turn whose end could bring the vote if nobody answers from now on. */
  voteTurn: number;
  /** True while the holder can still end this campaign: one answer a turn, starting now. */
  canStop: boolean;
  /** An answer would still help, but this power cannot pay for it now: the money or the action is missing. */
  unpaid: boolean;
  /** How many answers that takes. 0 when it cannot be stopped. */
  orders: number;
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

const zonesHeld = (state: GameState, faction: FactionId): number =>
  Object.values(state.zones).filter(z => z.controller === faction).length;

/** The great power with the most points. */
const frontRunner = (state: GameState): FactionId =>
  [...GREAT_POWERS].sort((a, b) => pointsOf(state, b) - pointsOf(state, a))[0];

/** The people of this zone have noticed that they are one of many. */
export const isRestless = (state: GameState, zoneId: string): boolean => {
  const holder = state.zones[zoneId]?.controller;
  return !!holder && state.restless?.[holder]?.zoneId === zoneId;
};

/** A power that has all but left the map, asking in a zone of whoever leads, or of whoever led when it began to ask. */
export const isFoothold = (state: GameState, by: FactionId, zoneId: string): boolean =>
  isGreat(by) && (state.zones[zoneId]?.controller === frontRunner(state) || campaignOf(state, by, zoneId)?.against === state.zones[zoneId]?.controller)
  && state.turn >= (zonesHeld(state, by) === 0 ? SUPPORT.foothold.landless.fromTurn : SUPPORT.foothold.fromTurn)
  && zonesHeld(state, by) <= SUPPORT.foothold.zones;

/** What a foothold adds to one order. */
const footholdGain = (state: GameState, by: FactionId): number =>
  SUPPORT.foothold.gain + (zonesHeld(state, by) === 0 ? SUPPORT.foothold.landless.gain : 0);

/** What support for this power grows by in this zone each turn, with or without an order. */
const tideOf = (state: GameState, by: FactionId, zoneId: string): number =>
  (ventureIn(state, by, zoneId) ? SUPPORT.venture : 0)
  + (isRestless(state, zoneId) ? SUPPORT.restless.drift : 0) + (isFoothold(state, by, zoneId) ? SUPPORT.foothold.drift : 0);

/** What one order of this power brings against this holder. The zone counts too, where one is given. */
export const gainOf = (state: GameState, by: FactionId, holder: FactionId, zoneId?: string): number =>
  SUPPORT.gain + pactBonus(state, by, holder) + exposedBonus(state, holder)
  + (zoneId && isRush(state, zoneId) ? SUPPORT.rush.gain : 0)
  + (zoneId && isRestless(state, zoneId) ? SUPPORT.restless.gain : 0)
  + (zoneId && isFoothold(state, by, zoneId) ? footholdGain(state, by) : 0)
  + (pointsOf(state, by) < pointsOf(state, holder) * SUPPORT.underdog.below ? SUPPORT.underdog.gain : 0);

/** How high support can go when this turn ends. Before the vote can come it stays just short of enough. */
const roofOn = (turn: number, startedTurn: number): number =>
  turn - startedTurn >= SUPPORT.warning ? SUPPORT.needed : SUPPORT.before;

const isHeld = (campaign: Campaign | undefined, turn: number): boolean => (campaign?.heldTurn ?? 0) >= turn;

/** Complete campaigns in the order in which they are counted. */
const inLine = (state: GameState, campaigns: Campaign[]): Campaign[] => campaigns
  .filter(c => c.support >= SUPPORT.needed && state.turn - c.startedTurn >= SUPPORT.warning)
  .sort((a, b) => a.startedTurn - b.startedTurn || pointsOf(state, a.by) - pointsOf(state, b.by) || a.by.localeCompare(b.by) || a.zoneId.localeCompare(b.zoneId));

/** The first turn whose end has a count to spare for this campaign, behind those of the same holder that are complete already. */
const freeCount = (state: GameState, by: FactionId, zoneId: string): number => {
  const holder = state.zones[zoneId].controller;
  const line = inLine(state, openCampaigns(state)).filter(c => c.against === holder && state.zones[c.zoneId]?.controller === holder);
  const mine = line.findIndex(c => c.by === by && c.zoneId === zoneId);
  const zones = new Set((mine < 0 ? line : line.slice(0, mine)).map(c => c.zoneId).filter(id => id !== zoneId));
  return state.turn + Math.floor(zones.size / SUPPORT.countsPerTurn);
};

/** What happens if the campaigner gives an order every turn from now on: how many it takes, and when the vote comes. */
const forecast = (state: GameState, by: FactionId, zoneId: string): { orders: number; voteTurn: number } => {
  const campaign = campaignOf(state, by, zoneId);
  const tide = tideOf(state, by, zoneId);
  const started = campaign?.startedTurn ?? state.turn;
  const gain = gainOf(state, by, campaign?.against ?? state.zones[zoneId].controller!, zoneId);
  let support = campaign?.support ?? 0;
  let orders = 0;
  for (let turn = state.turn; ; turn++) {
    if (isHeld(campaign, turn)) continue;
    const roof = roofOn(turn, started);
    const given = turn === state.turn && campaign?.lastTurn === turn;
    if (!given && support < roof) {
      support += gain;
      orders++;
    }
    support = Math.max(campaign?.support ?? 0, Math.min(roof, support + tide));
    if (support >= SUPPORT.needed && turn - started >= SUPPORT.warning) return { orders, voteTurn: Math.max(turn, freeCount(state, by, zoneId)) };
  }
};

/** The first turn whose end could bring the vote, if nobody answers. */
export const earliestVote = (state: GameState, campaign: Campaign): number =>
  forecast(state, campaign.by, campaign.zoneId).voteTurn;

const inReach = (state: GameState, faction: FactionId, zoneId: string): boolean => {
  const near = [zoneId, ...neighborsOf(zoneId)];
  return near.some(id => state.zones[id]?.controller === faction)
    || state.militaryUnits.some(u => u.owner === faction && u.status !== 'destroyed' && near.includes(u.location))
    || !!ventureIn(state, faction, zoneId)
    || isFoothold(state, faction, zoneId);
};

/** In a match that began with the walkthrough, nobody asks the player's zones before this turn. It has just told the player to claim one. */
export const GUIDED_CAMPAIGNS_FROM = 6;

const isSpared = (state: GameState, actor: FactionId, zoneId: string): boolean =>
  !!state.guided && state.turn < GUIDED_CAMPAIGNS_FROM && actor !== state.playerFaction && state.zones[zoneId].controller === state.playerFaction;

/** A zone that has walked out does not open to its old holder for this many turns. Otherwise it could be claimed back the next morning for less than it costs to keep it. */
export const DOOR_SHUT = 4;

const doorKey = (faction: FactionId, zoneId: string): string => `${faction}:${zoneId}`;

/** Called when a zone walks out on its holder while a turn ends. It opens again after that many full turns. */
export const closeDoor = (state: GameState, faction: FactionId, zoneId: string): void => {
  state.doorsShut = { ...state.doorsShut, [doorKey(faction, zoneId)]: state.turn + DOOR_SHUT + 1 };
};

/** Why this power may neither claim the zone nor ask its people yet: it walked out not long ago. Null when the door is open. */
export const doorProblem = (state: GameState, faction: FactionId, zoneId: string): string | null => {
  const opens = state.doorsShut?.[doorKey(faction, zoneId)] ?? 0;
  return state.turn < opens ? `${state.zones[zoneId].name} has just walked out on ${faction === state.playerFaction ? 'you' : named(state, faction)}. The door opens again on turn ${opens}.` : null;
};

/** Only a power that is behind starts a campaign, unless a new sea route has everybody asking everybody. */
export const mayStart = (state: GameState, actor: FactionId, zoneId: string): boolean =>
  !isSpared(state, actor, zoneId)
  && (behind(state, actor, state.zones[zoneId].controller!) || isRush(state, zoneId) || isRestless(state, zoneId));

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
  const promised = promiseProblem(state, actor, zoneId) ?? doorProblem(state, actor, zoneId);
  if (promised) return promised;
  if (!isGreat(holder)) return `The people of ${zone.name} stand by ${named(state, holder)}. Only zones held by a great power can be won over.`;
  if (isHeartland(zoneId, holder)) return `${zone.name} is the homeland of ${named(state, holder)}. Its people will not change sides.`;
  if (!campaignOf(state, actor, zoneId) && !mayStart(state, actor, zoneId))
    return `Only a power that is behind can start to win a zone over. You have ${pointsOf(state, actor)} points, ${named(state, holder)} ${pointsOf(state, holder)}.`;
  const asked = state.lastVotes?.[zoneId];
  if (asked !== undefined && state.turn - asked <= SUPPORT.rest)
    return `${zone.name} has just voted. Its people can be asked again from turn ${asked + SUPPORT.rest + 1}.`;
  const refused = campaignOf(state, actor, zoneId) ? undefined : state.turnedDown?.[`${actor}:${zoneId}`];
  if (refused !== undefined && state.turn - refused <= SUPPORT.rest)
    return `${zone.name} has just turned you down. You can ask again from turn ${refused + SUPPORT.rest + 1}.`;
  if (!inReach(state, actor, zoneId)) return 'You need a neighbouring zone, a unit in or next to this one, or a joint venture here.';
  if (forecast(state, actor, zoneId).voteTurn > RULES.maxTurns) return 'Too late: the vote could not come before the last turn ends.';
  return null;
};

/** What this power will really pay: economy stands in for the influence it lacks. The player and the rivals pay by the same rule. */
const priceFor = (state: GameState, actor: FactionId, price: ActionCost): ActionCost => {
  const { ip: asked = 0, ...rest } = price;
  const ip = Math.min(asked, Math.max(0, Math.floor(state.factions[actor].resources.influencePoints)));
  const eo = (price.eo ?? 0) + (asked - ip) * SUPPORT.economyPerInfluence;
  return { ...rest, ...(ip > 0 ? { ip } : {}), ...(eo > 0 ? { eo } : {}) };
};

/** Can it pay? When neither purse is deep enough, the reason names the rate, because the price alone would be a riddle. */
const payable = (state: GameState, actor: FactionId, listed: ActionCost): CommandPreview => {
  const check = affordable(state, actor, priceFor(state, actor, listed));
  if (check.ok || !check.cost.eo || apOf(state, actor) < check.cost.ap) return check;
  const { influencePoints, economicOutput } = state.factions[actor].resources;
  return refuse(check.cost, `Costs ${listed.ip} influence, or ${SUPPORT.economyPerInfluence} economy for each point you lack. You have ${Math.floor(influencePoints)} influence and ${Math.floor(economicOutput)} economy.`);
};

/** Pays, and keeps the bill: afterwards nobody can tell from the purse what the order cost. */
const settle = (state: GameState, actor: FactionId, cost: ActionCost, key: string): void => {
  pay(state, actor, cost);
  markUsed(state, key);
  keepBill(state, key, cost);
};

/** What an order of this turn in this zone cost. Undefined when there was none. */
export const paidFor = (state: GameState, actor: FactionId, what: 'campaign' | 'answer', zoneId: string): ActionCost | undefined =>
  state.paidThisTurn?.[usedKey(actor, what, zoneId)];

/** Money in politics, for the report of an order. Empty when influence alone did it. */
const moneyTalked = (cost: ActionCost): string => (cost.eo ? ` It took ${describeCost(cost).replace(', ', ' and ')}: money talks where influence has run out.` : '');

const usedKey = (actor: FactionId, what: string, zoneId: string): string => onceKey(actor, what, zoneId);

/** What the next campaign order costs this power now. */
export const campaignCost = (state: GameState, actor: FactionId): ActionCost => priceFor(state, actor, SUPPORT.cost);

export const checkCampaign = (state: GameState, actor: FactionId, zoneId: string): CommandPreview => {
  const cost = campaignCost(state, actor);
  const problem = campaignProblem(state, actor, zoneId);
  if (problem) return refuse(cost, problem);
  if (wasUsed(state, usedKey(actor, 'campaign', zoneId))) return refuse(cost, 'Already done here this turn.');
  const campaign = campaignOf(state, actor, zoneId);
  if (campaign && campaign.support >= SUPPORT.needed) {
    const turn = earliestVote(state, campaign);
    return refuse(cost, turn > state.turn ? `Support is complete. The ballot boxes are busy next door, so the zone votes on turn ${turn}.`
      : 'Support is complete. The zone votes when the turn ends.');
  }
  if (campaign && isHeld(campaign, state.turn))
    return refuse(cost, `${capital(named(state, campaign.against))} has answered. Your next order here can come on turn ${campaign.heldTurn! + 1}.`);
  if (campaign && campaign.support >= roofOn(state.turn, campaign.startedTurn))
    return refuse(cost, `Support cannot rise further before turn ${campaign.startedTurn + SUPPORT.warning}.`);
  return payable(state, actor, SUPPORT.cost);
};

/** Zones this power could campaign for now or once it can pay, best first: the most advanced, then the nearest to a vote. */
export const campaignOptions = (state: GameState, faction: FactionId): CampaignOption[] =>
  Object.values(state.zones)
    .filter(zone => campaignProblem(state, faction, zone.id) === null)
    .map((zone): CampaignOption => ({
      zoneId: zone.id, against: zone.controller!, support: campaignOf(state, faction, zone.id)?.support ?? 0,
      gain: gainOf(state, faction, zone.controller!, zone.id), ...forecast(state, faction, zone.id), check: checkCampaign(state, faction, zone.id),
    }))
    .sort((a, b) => b.support - a.support || a.orders - b.orders || worth(state, b.zoneId) - worth(state, a.zoneId) || a.zoneId.localeCompare(b.zoneId));

/** What the zone would bring in points. */
const worth = (state: GameState, zoneId: string): number => {
  const { resources: r, type } = state.zones[zoneId];
  return 10 + r.shipping * 2 + (r.oil + r.gas) * 1.5 + (type === 'chokepoint' ? 20 : 0) + landmarkStake(state, zoneId);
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

/** Support before a change, for the event, when the change is not the usual one. */
const changed = (before: number, after: number, usual: number): { before?: number } => (after - before === usual ? {} : { before });

/** Call checkCampaign first. The player and the rivals use the same one. */
export const runCampaign = (state: GameState, actor: FactionId, zoneId: string): void => {
  const zone = state.zones[zoneId];
  const against = zone.controller!;
  const cost = campaignCost(state, actor);
  settle(state, actor, cost, usedKey(actor, 'campaign', zoneId));
  const known = campaignOf(state, actor, zoneId);
  const campaign: Campaign = known ?? { zoneId, by: actor, against, support: 0, startedTurn: state.turn, lastTurn: state.turn };
  if (!known) state.campaigns = [...openCampaigns(state), campaign];
  const before = campaign.support;
  campaign.support = Math.min(roofOn(state.turn, campaign.startedTurn), before + gainOf(state, actor, against, zoneId));
  campaign.lastTurn = state.turn;
  emit(state, {
    kind: 'support', actor, target: against, zoneId, importance: weightOf(state, actor, against),
    title: known ? `${shortName(state, actor)} gains support in ${zone.name}` : `${shortName(state, actor)} campaigns for support in ${zone.name}`,
    text: outlook(state, campaign) + moneyTalked(cost),
    data: { status: known ? 'grew' : 'started', by: actor, against, support: campaign.support, ...changed(before, campaign.support, SUPPORT.gain) },
  });
  updateTension(state, actor, against, SUPPORT.tension);
};

/** Once support is complete the vote is certain. It opens again if the campaign stalls and support fades. */
const isOpenToAnswer = (campaign: Campaign): boolean => campaign.support < SUPPORT.needed;

/** The price of the next answer in influence. Being everywhere at once is dear. */
const answerPrice = (state: GameState, actor: FactionId, zoneId?: string): ActionCost => {
  const heard = zoneId ? Math.max(0, ...campaignsIn(state, zoneId).filter(c => c.against === actor).map(c => c.answers ?? 0)) : 0;
  const given = (state.usedThisTurn ?? []).filter(key => key.startsWith(usedKey(actor, 'answer', ''))).length;
  return { ...SUPPORT.answerCost, ip: (SUPPORT.answerCost.ip ?? 0) + given * SUPPORT.answerStep + zonesTooMany(state, actor) * SUPPORT.answerPerZone
    + heard * SUPPORT.answerAgain };
};

/** What the next answer costs this power this turn, economy for missing influence included. */
export const answerCost = (state: GameState, actor: FactionId, zoneId?: string): ActionCost => priceFor(state, actor, answerPrice(state, actor, zoneId));

/** The holder answers every campaign in one of its zones. */
export const checkAnswer = (state: GameState, actor: FactionId, zoneId: string): CommandPreview => {
  const cost = answerCost(state, actor, zoneId);
  const zone = state.zones[zoneId];
  if (!zone) return refuse(cost, 'Unknown zone.');
  if (zone.controller !== actor) return refuse(cost, 'You can only answer in your own zones.');
  const open = campaignsIn(state, zoneId).filter(c => c.against === actor);
  const rule = banned(state, actor, 'answer_campaign');
  if (rule) return refuse(cost, rule);
  if (open.length === 0) return refuse(cost, 'Nobody is campaigning here.');
  if (!open.some(isOpenToAnswer)) return refuse(cost, 'Support is complete. It is too late to answer.');
  if (wasUsed(state, usedKey(actor, 'answer', zoneId))) return refuse(cost, 'Already done here this turn.');
  return payable(state, actor, answerPrice(state, actor, zoneId));
};

/** Takes support away. A campaign with none left is over, and its people do not want to hear from that power for a while. */
const weaken = (state: GameState, met: Campaign[], amount: number): void => {
  met.forEach(c => {
    c.support = Math.max(0, c.support - amount);
    if (c.support === 0) (state.turnedDown ??= {})[`${c.by}:${c.zoneId}`] = state.turn;
  });
  state.campaigns = openCampaigns(state).filter(c => c.support > 0);
};

/** A power gives its own campaign up. The zone does not want to hear from it for a while, as after an answer that ended it. */
export const dropCampaign = (state: GameState, by: FactionId, zoneId: string): void => {
  const mine = campaignOf(state, by, zoneId);
  if (mine) weaken(state, [mine], SUPPORT.needed);
};

/**
 * The first turn on which an answer given now keeps this campaign from growing. That is the campaigner's next chance to give an order:
 * this turn when it has not had it yet, the next one when it has. So an answer weighs the same for the player and for a rival.
 */
const heldBy = (state: GameState, c: Campaign): number =>
  c.lastTurn === state.turn || (c.by === state.playerFaction && state.phase === 'assessment') ? state.turn + 1 : state.turn;

/** Call checkAnswer first. */
export const answerCampaigns = (state: GameState, actor: FactionId, zoneId: string): void => {
  const cost = answerCost(state, actor, zoneId);
  settle(state, actor, cost, usedKey(actor, 'answer', zoneId));
  const met = campaignsIn(state, zoneId).filter(c => c.against === actor && isOpenToAnswer(c));
  // The event names one of them: the player's own, or else the most advanced.
  const main = met.find(c => c.by === state.playerFaction) ?? met[0];
  const before = main.support;
  met.forEach(c => {
    c.heldTurn = heldBy(state, c);
    c.answers = (c.answers ?? 0) + 1;
  });
  weaken(state, met, SUPPORT.answer);
  const rows = met.map(c => `${named(state, c.by)} falls to ${Math.round(c.support)}`);
  const left = met.filter(c => c.support > 0);
  emit(state, {
    kind: 'support', actor, target: main.by, zoneId, importance: weightOf(state, actor, ...met.map(c => c.by)),
    title: `${shortName(state, actor)} answers the campaign in ${state.zones[zoneId].name}`,
    text: `Support for ${joinList(rows)}. ${left.length > 0 ? 'Nothing grows there for one turn.'
      : `The campaign is over, and cannot start again before turn ${state.turn + SUPPORT.rest + 1}.`}${moneyTalked(cost)}`,
    data: { status: 'answered', by: main.by, against: actor, support: main.support, ...changed(before, main.support, -SUPPORT.answer) },
  });
};

/**
 * Takes support from every campaign against this power that is not complete yet. Returns how many it hit.
 * For orders that cost their own price.
 */
export const easeCampaigns = (state: GameState, holder: FactionId, amount: number): number => {
  const met = campaignsAgainst(state, holder).filter(isOpenToAnswer);
  weaken(state, met, amount);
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
  if (state.restless?.[c.against]?.zoneId === c.zoneId) delete state.restless[c.against];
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

/** The speech of whoever comes second. */
const CONCESSIONS = [
  'The concession speech was three words long, and two of them were "for now".',
  'It congratulates the winner on a clean count and has asked for the boxes to be weighed.',
  'The campaign office stays open. The balloons were on a two-year lease.',
  'It calls the result a mandate, without saying whose.',
  'The victory party went ahead. The catering could not be cancelled.',
] as const;

/** The campaign of a power that came second, turned against the new holder. Undefined when too little is left of it, or its own homeland said no. */
const secondPlace = (state: GameState, c: Campaign, winner: FactionId): Campaign | undefined => {
  const support = Math.floor(c.support * SUPPORT.runnerUp.share);
  if (support < SUPPORT.runnerUp.least || isHeartland(c.zoneId, winner)) return undefined;
  const name = state.zones[c.zoneId].name;
  emit(state, {
    kind: 'support', actor: c.by, target: winner, zoneId: c.zoneId, importance: weightOf(state, c.by, winner),
    title: `${shortName(state, c.by)} comes second in ${name}`,
    text: `It keeps ${support} of its ${Math.round(c.support)} support, now against ${named(state, winner)}, and may ask again from turn ${state.turn + SUPPORT.rest + 1}. `
      + CONCESSIONS[(Object.keys(ZONES).indexOf(c.zoneId) + state.turn) % CONCESSIONS.length],
    data: { status: 'faded', by: c.by, against: winner, support, before: c.support },
  });
  // Nobody asks while the zone rests, so nothing grows and nothing fades until then.
  return { zoneId: c.zoneId, by: c.by, against: winner, support, startedTurn: state.turn, lastTurn: state.turn, heldTurn: state.turn + SUPPORT.rest };
};

/**
 * Fades what was left alone and settles what has reached 100. Called by resolveTurn after rememberTurn.
 *
 * - A power loses at most one zone a turn this way. Campaigns that are complete wait for the next count and lose nothing by it.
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
    // An answer stops the clock: nothing grows, and nothing fades by itself.
    if (!isHeld(c, state.turn)) {
      const waits = c.support >= SUPPORT.needed && state.turn - c.startedTurn >= SUPPORT.warning;
      const moved = c.support + tideOf(state, c.by, c.zoneId) - (c.lastTurn === state.turn || waits ? 0 : SUPPORT.fade);
      c.support = Math.max(0, moved);
    }
    c.support = Math.min(roofOn(state.turn, c.startedTurn), c.support);
    if (c.support > 0) running.push(c);
    else giveUp(state, c, 'Nobody kept the campaign going, and people have moved on.');
  }
  const settled = new Set<string>();
  const stays: Campaign[] = [];
  const counts: Partial<Record<FactionId, number>> = {};
  for (const c of inLine(state, running)) {
    if (settled.has(c.zoneId) || (counts[c.against] ?? 0) >= SUPPORT.countsPerTurn) continue;
    counts[c.against] = (counts[c.against] ?? 0) + 1;
    settled.add(c.zoneId);
    changeHands(state, c);
    running.filter(other => other !== c && other.zoneId === c.zoneId).forEach(other => {
      const next = secondPlace(state, other, c.by);
      if (next) stays.push(next);
      else giveUp(state, other, `${state.zones[c.zoneId].name} has chosen ${named(state, c.by)}.`);
    });
  }
  state.campaigns = [...running.filter(c => !settled.has(c.zoneId)), ...stays];
  stepRestless(state);
};

/** What people say when they notice that they are one of many. About the ministry, never about them. */
const UNREST_LINES = [
  'The portrait of the head of state has arrived. It was addressed to the zone next door.',
  'The governor waved at the harbour and asked what it was called.',
  'The ministry has a map of its zones. This one is under the coffee cup.',
  'The annual visit of the minister took nine minutes, eight of them for the photograph.',
  'The help line is answered in the capital, between eleven and a quarter past.',
  'The budget lists it under "other".',
  'The new flag was delivered with instructions for a different pole.',
  'Its last letter to the capital came back marked "address unknown, love the stamp".',
] as const;

/** One dry line, the same for everybody who looks. */
const unrestLine = (state: GameState, zoneId: string): string =>
  UNREST_LINES[(Object.keys(ZONES).indexOf(zoneId) + (state.rng?.seed ?? 0) + (state.restless?.[state.zones[zoneId].controller!]?.sinceTurn ?? 0)) % UNREST_LINES.length];

/** What the unrest means, with its numbers, for a zone that is restless now. Empty for any other. */
export const describeUnrest = (state: GameState, zoneId: string): string => {
  const holder = state.zones[zoneId]?.controller;
  const unrest = holder ? state.restless?.[holder] : undefined;
  if (!holder || unrest?.zoneId !== zoneId) return '';
  const { gain, drift } = SUPPORT.restless;
  return `Until turn ${unrest.untilTurn} any great power may campaign here: each order brings ${gain} more, and support grows by ${drift} a turn.`;
};

/** Every restless zone. All of them are public. */
export const restlessZones = (state: GameState): RestlessZone[] =>
  GREAT_POWERS.flatMap(f => (state.restless?.[f] && isRestless(state, state.restless[f].zoneId) ? [state.restless[f]] : []));

/**
 * Large realms lose sight of their edges. A power beyond the limit has one restless zone at a time: the one with the smallest garrison,
 * so whoever holds it can choose which. It calms down when its time is up, unless somebody is campaigning there by then.
 */
const stepRestless = (state: GameState): void => {
  const { zones: limit, fromTurn, turns } = SUPPORT.restless;
  const next = state.turn + 1;
  for (const holder of GREAT_POWERS) {
    const mine = Object.values(state.zones).filter(z => z.controller === holder);
    const now = state.restless?.[holder];
    if (now) {
      const busy = campaignsIn(state, now.zoneId).length > 0;
      if (isRestless(state, now.zoneId) && (busy || (mine.length > limit && now.untilTurn >= next))) continue;
      delete state.restless![holder];
    }
    // Nobody is told about unrest that no vote could follow any more.
    if (mine.length <= limit || next < fromTurn || next + SUPPORT.warning > RULES.maxTurns) continue;
    const [zone] = mine
      .filter(z => z.id !== now?.zoneId && !isHeartland(z.id, holder) && next - (state.lastVotes?.[z.id] ?? -SUPPORT.rest - 1) > SUPPORT.rest)
      .sort((a, b) => (a.militaryPresence[holder] ?? 0) - (b.militaryPresence[holder] ?? 0) || a.id.localeCompare(b.id));
    if (!zone) continue;
    (state.restless ??= {})[holder] = { zoneId: zone.id, sinceTurn: next, untilTurn: Math.min(RULES.maxTurns, state.turn + turns) };
    emit(state, {
      kind: 'support', actor: holder, target: holder, zoneId: zone.id, importance: weightOf(state, holder),
      title: `${zone.name} grows restless`,
      text: `${capital(named(state, holder))} holds ${mine.length} zones, and ${zone.name} has the smallest garrison of them. ${describeUnrest(state, zone.id)} ${unrestLine(state, zone.id)}`,
      // Its own support is what fades here.
      data: { status: 'faded', by: holder, against: holder, support: 0 },
    });
  }
};
/** "The zone votes when this turn ends", for a campaign as it stands. */
export const describeVote = (state: GameState, campaign: Campaign): string => {
  const turn = earliestVote(state, campaign);
  if (turn > RULES.maxTurns) return 'No time left for a vote';
  if (turn > state.turn) return `Vote on turn ${turn} at the earliest`;
  return campaign.support >= SUPPORT.needed ? 'The zone votes when this turn ends' : 'One more order, and the zone votes when this turn ends';
};

/** Where a campaign stands for its holder: how close the vote is, and what it takes to stop it. */
export const voteOutlook = (state: GameState, campaign: Campaign): VoteOutlook => {
  const { support, against, zoneId } = campaign;
  const voteTurn = earliestVote(state, campaign);
  const open = isOpenToAnswer(campaign) && !banned(state, against, 'answer_campaign');
  const canPayNow = payable(state, against, answerPrice(state, against, zoneId)).ok;
  const given = wasUsed(state, usedKey(against, 'answer', zoneId));
  // An answer can be given now, has been given, or can wait for a turn because the vote is not due yet.
  const canStop = open && (voteTurn > state.turn || (canPayNow && !given));
  return { support, voteTurn, canStop, unpaid: open && !given && !canPayNow, orders: canStop ? Math.ceil(support / SUPPORT.answer) : 0 };
};

const countOf = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** One line for a button: what an answer does now. */
export const describeAnswer = (state: GameState, actor: FactionId, zoneId: string): string => {
  const open = campaignsIn(state, zoneId).filter(c => c.against === actor && isOpenToAnswer(c));
  if (open.length === 0) return `At ${SUPPORT.needed} the zone changes hands`;
  const after = (c: Campaign): number => Math.max(0, Math.round(c.support - SUPPORT.answer));
  const rows = joinList(open.map(c => `Support for ${named(state, c.by)} ${Math.round(c.support)} to ${after(c)}`));
  const more = Math.ceil(Math.max(...open.map(after)) / SUPPORT.answer);
  return more === 0 ? `${rows}. That ends the campaign`
    : `${rows}, and no growth for a turn. ${countOf(more, 'more answer')} to end it, each ${SUPPORT.answerAgain} influence dearer than the last. At ${SUPPORT.needed} the zone changes hands`;
};

/** Where the extra support comes from, for the button of the order. */
const extrasOf = (state: GameState, actor: FactionId, zoneId: string): string[] => {
  const holder = state.zones[zoneId].controller;
  const exposed = holder ? exposedBonus(state, holder) : 0;
  return [
    ...(isRush(state, zoneId) ? [`${SUPPORT.rush.gain} from the rush for the new sea route`] : []),
    ...(isRestless(state, zoneId) ? [`${SUPPORT.restless.gain} from a zone that is restless`] : []),
    ...(exposed > 0 ? [`${exposed} from the speech in which ${named(state, holder!)} said what it wants`] : []),
    ...(isFoothold(state, actor, zoneId) ? [`${footholdGain(state, actor)} from people who like a comeback`] : []),
  ];
};

/** One line for a button: what a campaign order does now. */
export const describeCampaign = (state: GameState, actor: FactionId, zoneId: string): string => {
  const holder = state.zones[zoneId].controller!;
  const { orders, voteTurn } = forecast(state, actor, zoneId);
  const campaign = campaignOf(state, actor, zoneId);
  const now = campaign?.support ?? 0;
  const next = Math.max(now, Math.min(roofOn(state.turn, campaign?.startedTurn ?? state.turn), now + gainOf(state, actor, holder, zoneId)));
  const extras = extrasOf(state, actor, zoneId);
  const change = `Support ${Math.round(now)} to ${Math.round(next)}${extras.length > 0 ? ` with ${joinList(extras)}` : ''}. At ${SUPPORT.needed} the zone changes hands`;
  return orders <= 1 && voteTurn === state.turn ? `${change}: it votes for you when this turn ends`
    : `${change}: ${countOf(orders, 'order')} needed, vote on turn ${voteTurn} at the earliest`;
};
