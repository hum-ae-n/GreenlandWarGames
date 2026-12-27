// Scripted players for the simulation and the engine tests. They only use runCommand, like a person would.
import { ZONES } from '../../src/data/zones';
import type { FactionId, Resources } from '../../src/types/game';
import { stageIsFree } from '../../src/game/acts';
import { treatiesOf } from '../../src/game/treaties';
import { runCommand, previewCommand } from '../../src/game/commands';
import { dealOdds } from '../../src/game/commands/deals';
import { TRADE_DEAL_TEMPLATES, calculateDealEffects } from '../../src/game/commands/economyData';
import type { OfferEffect } from '../../src/game/commands/offerEffects';
import { dealIncome } from '../../src/game/economics';
import { activePlans } from '../../src/game/threats';
import { threatNumbers } from '../../src/game/ultimatum';
import { ambitionChoices, ambitionOf, clockOf } from '../../src/game/ambitions';
import { counterOf } from '../../src/game/countermoves';
import type { DifficultyId } from '../../src/game/difficulty';
import type { GameEvt } from '../../src/game/events';
import { objectiveValue, openFlashpoints } from '../../src/game/flashpoints';
import { fundingIdeas, grandProjectCost } from '../../src/game/grandProjects';
import { checkOperation, eligibleUnits, suggestForce, unitsAt } from '../../src/game/operations';
import { nextStepOf } from '../../src/game/nextStep';
import { openOffers } from '../../src/game/opportunities';
import { eventsThisTurn } from '../../src/game/history';
import { landmarkSites, landmarkStake } from '../../src/game/landmarks';
import type { GameCommand, GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { CLIENTS } from '../../src/game/orbit';
import { SUPPORT, campaignOptions, campaignsAgainst, voteOutlook } from '../../src/game/support';
import { treatyOdds } from '../../src/game/reputation';
import { RULES, needOf, ownGoalOf } from '../../src/game/rules';
import { newTreaties } from '../../src/game/state';
import { TECH_TREE, turnsLeft } from '../../src/game/technology';
import { MAJOR_POWERS, forceStrength, goalProgress } from '../../src/game/victory';

/** The peacemaker is a competent player that works for Arctic Peace and for nothing else. Not among the usual three. */
export type BotName = 'passive' | 'claimer' | 'competent' | 'peacemaker';
export const BOT_NAMES: readonly BotName[] = ['passive', 'claimer', 'competent'];

export interface MatchRun {
  session: GameSession;
  events: GameEvt[];
  /** Commands that were refused although the bot had checked them, or anything else that looks wrong. */
  problems: string[];
  /** Economy that the bot paid in place of influence. */
  bought: { answers: number; campaigns: number };
  /** Emergency sessions called against a rival about to win. */
  sessions: number;
}

type Table = MatchRun;

const play = (table: Table, command: GameCommand): boolean => {
  const economy = command.type === 'campaign' || command.type === 'answer_campaign' ? previewCommand(table.session, command).cost.eo ?? 0 : 0;
  if (command.type === 'campaign') table.bought.campaigns += economy;
  if (command.type === 'answer_campaign') table.bought.answers += economy;
  const result = runCommand(table.session, command);
  if (result.ok && command.type === 'call_session') table.sessions++;
  if (!result.ok) table.problems.push(`${command.type}: ${result.reason}`);
  table.session = result.session;
  table.events.push(...result.events);
  return result.ok;
};

const legal = (session: GameSession, command: GameCommand): boolean => previewCommand(session, command).ok;

type Choice = NonNullable<GameSession['game']['activeCrisis']>['choices'][number];

const num = (value: unknown): number => (typeof value === 'number' ? value : 0);

const worth = (c: Record<string, unknown> = {}): number => {
  const tension = (c.tensionChange as { amount: number }[] | undefined ?? []).reduce((s, t) => s + t.amount, 0);
  return num(c.legitimacyChange) + num(c.economicChange) / 3 + num(c.influenceChange) / 2 - tension / 2
    - (c.unitLoss ? 20 : 0) - (c.triggerCombat ? 20 : 0);
};

const choiceValue = (c: Choice): number => {
  const p = (c.successChance ?? 100) / 100;
  return worth(c.consequences) * p + worth(c.failureConsequences) * (1 - p);
};

const plays = (bot: BotName): boolean => bot === 'competent' || bot === 'peacemaker';

/** Every bot has to answer what the game asks. Passive ones take the last option, which is usually to do nothing. */
const answerPrompts = (table: Table, careful: boolean): void => {
  const crisis = table.session.game.activeCrisis;
  if (crisis) {
    const best = careful
      ? [...crisis.choices].sort((a, b) => choiceValue(b) - choiceValue(a))[0]
      : crisis.choices[crisis.choices.length - 1];
    play(table, { type: 'resolve_crisis', choiceId: best.id });
  }
  if (table.session.game.nuclearPrompt)
    play(table, { type: 'resolve_nuclear', choice: careful ? 'deescalate' : 'maintain' });
};

const deltaWorth = (d: Partial<Resources>): number => (d.economicOutput ?? 0) / 3 + (d.influencePoints ?? 0) / 2 + (d.legitimacy ?? 0)
  + (d.militaryReadiness ?? 0) * 0.4 + (d.icebreakerCapacity ?? 0);

/** What an offer's effects are worth to a sensible player, on the same scale as a price. */
const effectWorth = (e: OfferEffect, turnsToGo: number, me: FactionId): number => {
  switch (e.kind) {
    case 'gain': return deltaWorth(e.delta) * (e.who ? -0.4 : 1);
    // What it pays each turn, less a part of what the other side makes of it.
    case 'contract': {
      const deal = { factions: [e.with, me], effects: calculateDealEffects(e.type, e.with) } as Parameters<typeof dealIncome>[0];
      const turns = Math.min(TRADE_DEAL_TEMPLATES[e.type].defaultDuration || turnsToGo, turnsToGo);
      return turns * (deltaWorth(dealIncome(deal, me)) - deltaWorth(dealIncome(deal, e.with)) * 0.4);
    }
    case 'tension': return e.with === 'indigenous' ? 0 : -e.change * 0.35;
    case 'garrison': return Math.abs(e.change) * 1.2;
    case 'field': return Object.values(e.add).reduce((s, n) => s + (n ?? 0), 0) * turnsToGo * 0.3;
    case 'repair': return e.unitId ? 0 : e.amount * 0.6;
    case 'harm': return e.amount * 0.2;
    case 'unit': return 18;
    case 'treaty': return 9;
    case 'income': return 2 * Math.min(e.turns, turnsToGo);
    case 'intel': return 1;
    case 'standing': return 1;
    case 'stand_down': return 16;
    case 'gamble': {
      const side = (list: OfferEffect[]): number => list.reduce((s, x) => s + effectWorth(x, turnsToGo, me), 0);
      return (side(e.win) * e.chance + side(e.lose) * (100 - e.chance)) / 100;
    }
    // The answers to a treaty question and to an ultimatum are weighed elsewhere, or not at all.
    default: return 0;
  }
};

/** The best offer on the table, when it beats an ordinary order. */
const bestOffer = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const turnsToGo = 21 - game.turn;
  const rows = openOffers(game).filter(o => !o.kind || o.kind === 'deal').flatMap(offer => offer.options.map(option => ({
    command: { type: 'take_opportunity', opportunityId: offer.id, optionId: option.id } as GameCommand,
    worth: option.effects.reduce((s, e) => s + effectWorth(e, turnsToGo, game.playerFaction), 0)
      - (option.cost.eo ?? 0) / 3 - (option.cost.ip ?? 0) / 2 - (option.cost.legitimacy ?? 0),
  })));
  const best = rows.filter(r => r.worth >= 4 && legal(session, r.command)).sort((a, b) => b.worth - a.worth)[0];
  return best?.command ?? null;
};

/** Points that a zone brings, and so what losing it costs. Unlike zoneValue it knows nothing of plans. */
const pointsIn = ({ game }: GameSession, id: string): number => {
  const z = game.zones[id];
  return 10 + z.resources.shipping * 2 + (z.resources.oil + z.resources.gas) * 1.5 + (z.type === 'chokepoint' ? 20 : 0)
    + (ZONES[id].controller !== game.playerFaction ? RULES.expansionPoints : 0) + landmarkStake(game, id);
};

/** Weighs what each answer to an ultimatum costs against the zone it is about, with the odds on the card. Better walls count as an answer. */
const bestStand = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const plan = activePlans(game).find(p => p.turn === game.turn && p.demand && p.answered === 'open');
  const offer = plan && openOffers(game).find(o => o.id === plan.offerId);
  if (!plan?.demand || !offer) return null;
  const { odds, win, bluff } = threatNumbers(game, plan);
  const stake = pointsIn(session, plan.zoneId) * (win / 100);
  const answer = (optionId: string): GameCommand => ({ type: 'take_opportunity', opportunityId: offer.id, optionId });
  const { demand } = plan;
  const asked = demand.kind === 'tribute' ? demand.amount * (demand.resource === 'economicOutput' ? 1 / 3 : 1 / 2) * 1.4
    : demand.kind === 'notice' ? ((ambitionOf(game, game.playerFaction)?.id ?? ownGoalOf(game.playerFaction)) === 'diplomatic' ? 36 : 18)
      : demand.kind === 'campaign' ? pointsIn(session, demand.zoneId) * ((game.campaigns ?? []).find(c => c.by === game.playerFaction && c.zoneId === demand.zoneId)?.support ?? 0) / 130
        : 20;
  const { price, shame, applause } = RULES.threats.call;
  const fortify: GameCommand = { type: 'zone_action', actionId: 'fortify', zoneId: plan.zoneId };
  const walls = legal(session, fortify) ? runCommand(session, fortify).session.game : null;
  const rows = [
    { command: answer('pay'), costs: asked },
    { command: answer('refuse'), costs: (odds / 100) * stake },
    { command: answer('call'), costs: price / 2 + (1 - bluff / 100) * stake - (bluff / 100) * (applause.influence / 2 + applause.legitimacy * 0.3 + shame * 0.3) },
    // An action, the money, and what is left of the risk.
    ...(walls ? [{ command: fortify, costs: 20 + (threatNumbers(walls, plan).odds / 100) * stake }] : []),
  ].filter(row => legal(session, row.command)).sort((a, b) => a.costs - b.costs);
  return rows[0]?.command ?? null;
};

/** What a rival's move against the declared goal takes away when nobody answers, on the scale of a price. */
const setBack = (session: GameSession, hit: OfferEffect, turnsToGo: number): number => {
  const { game } = session;
  switch (hit.kind) {
    case 'lose_treaty': return 10 + (ambitionOf(game, game.playerFaction)?.id === 'diplomatic' ? 16 : 0);
    case 'cut_income': return (hit.about * Math.min(hit.turns, turnsToGo)) / 3 + 8;
    case 'lose_stream': return (hit.perTurn * Math.min(8, turnsToGo)) / 3 + 5;
    case 'arm': return hit.strength * 0.22;
    case 'wear': return hit.amount * 0.22;
    case 'walkout': return pointsIn(session, hit.zoneId) * 0.8;
    case 'delay': return hit.turns * 16;
    case 'smear': return hit.amount * 1.8;
    case 'estrange': return 26;
    case 'tension': return hit.change * 0.6;
    default: return 0;
  }
};

/** Pays the cheaper of the two answers when it costs less than the set-back. A goal that has slipped away is not worth a basket of fruit. */
const bestAnswerToRival = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const counter = counterOf(game);
  const offer = counter && openOffers(game).find(o => o.id === counter.offerId);
  const hit = offer?.silence?.effects[0];
  if (!offer || !hit) return null;
  const goal = goalProgress(session).find(g => g.type === counter.goal);
  // What costs a zone hurts whoever wants to win by something else as well.
  const lost = setBack(session, hit, 21 - game.turn) * (goal?.reachable === false && hit.kind !== 'walkout' ? 0.5 : 1);
  const [best] = offer.options.map(({ id, cost, effects }) => ({
    command: { type: 'take_opportunity', opportunityId: offer.id, optionId: id } as GameCommand,
    costs: cost.ap * 14 + (cost.eo ?? 0) / 3 + (cost.ip ?? 0) / 2 + (cost.legitimacy ?? 0) * (counter.goal === 'scientific' ? 2 : 1)
      + effects.reduce((sum, e) => sum + (e.kind === 'tension' ? e.change * (counter.goal === 'nobel_peace' ? 1 : 0.35) : 0), 0),
  })).filter(row => legal(session, row.command)).sort((a, b) => a.costs - b.costs);
  return best && best.costs < lost ? best.command : null;
};

/** The order that the line names, once a turn: whoever has told the world what it wants gives it at least that. */
const promised = (session: GameSession): GameCommand | null => {
  const step = nextStepOf(session);
  return step?.declared && step.state === 'order' && step.order?.ok && step.order.command && legal(session, step.order.command) ? step.order.command : null;
};

const zoneValue = (session: GameSession, id: string): number => {
  const z = session.game.zones[id];
  return 10 + z.resources.shipping * 2 + (z.resources.oil + z.resources.gas) * 1.5 + (z.type === 'chokepoint' ? 20 : 0)
    + objectiveValue(session.game, session.game.playerFaction, id) * 0.4 + landmarkStake(session.game, id);
};

const bestClaim = (session: GameSession): GameCommand | null => {
  const options = Object.keys(session.game.zones)
    .map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'claim', zoneId }))
    .filter(c => legal(session, c));
  return options.sort((a, b) => zoneValue(session, zoneOf(b)) - zoneValue(session, zoneOf(a)))[0] ?? null;
};

const zoneOf = (c: GameCommand): string => ('zoneId' in c && c.zoneId ? c.zoneId : '');

const RESEARCH_PATH = [
  // The shortest way to two final technologies: seven steps.
  'arctic_council_influence', 'indigenous_partnerships', 'offshore_drilling', 'diplomatic_corps',
  'soft_power_projection', 'deep_sea_mining', 'rare_earth_processing', 'intelligence_network', 'arctic_treaty_system',
];

/** Pays the next stage of the grand project that promises most, unless a rival is about to win the race. */
const bestFunding = (session: GameSession): GameCommand | null => {
  const [best] = fundingIdeas(session.game, session.game.playerFaction);
  const free = stageIsFree(session.game, session.game.playerFaction);
  if (!best || best.value < (free || session.game.factions[session.game.playerFaction].resources.economicOutput > SPEND_FROM ? 25 : 40)) return null;
  const order: GameCommand = { type: 'fund_project', projectId: best.projectId };
  return legal(session, order) ? order : null;
};

/** Shows the flag once a turn in a contested zone, and sends up to two units there. */
const bestContest = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const me = game.playerFaction;
  for (const { zoneId } of openFlashpoints(game)) {
    const shown = eventsThisTurn(game).some(e =>
      e.kind === 'zone_action' && e.actor === me && e.zoneId === zoneId);
    const presence = (['fortify', 'patrol'] as const)
      .map((actionId): GameCommand => ({ type: 'zone_action', actionId, zoneId })).find(c => legal(session, c));
    if (!shown && presence && objectiveValue(game, me, zoneId) > 0) return presence;
    if (unitsAt(game, zoneId, me).length >= 2) continue;
    const unit = eligibleUnits(game, me, 'patrol', zoneId).find(u =>
      u.location !== zoneId && !openFlashpoints(game).some(f => f.zoneId === u.location));
    if (!unit) continue;
    const options: GameCommand[] = [
      { type: 'move_units', unitIds: [unit.id], toZoneId: zoneId },
      { type: 'operation', operation: 'patrol', unitIds: [unit.id], zoneId },
    ];
    const order = options.find(c => legal(session, c));
    if (order) return order;
  }
  return null;
};

/** Economy it will not touch to win people over. It buys an answer only when the zone votes otherwise. What is not urgent waits for influence. */
const KEPT = { answer: 40, second: Infinity, campaign: 50 } as const;
/**
 * The most it pays for a bought answer, for each point that the zone is worth: a few missing points of influence, not a whole price. An order
 * of its own wins more for the same money. In the last turns nobody comes back, so any price is right.
 */
const BOUGHT = { perPoint: 0.6, lastTurns: 2 } as const;

/** Economy may pay for missing influence, as long as enough of it is left. */
const canSpare = (session: GameSession, command: GameCommand, kept: number): boolean => {
  const { cost, ok } = previewCommand(session, command);
  return ok && (!cost.eo || session.game.factions[session.game.playerFaction].resources.economicOutput - cost.eo >= kept);
};

/**
 * Fights for a zone it can still keep: at once when the vote is close, and to finish off a campaign it has already answered.
 * It does not answer the first order of each campaign, because everything has a price.
 */
const bestAnswer = (session: GameSession, urgent: boolean): GameCommand | null => {
  const { game } = session;
  const pressing = campaignsAgainst(game, game.playerFaction)
    .map(c => ({ c, look: voteOutlook(game, c) }))
    .filter(({ c, look }) => look.canStop && (look.voteTurn <= game.turn || (!urgent && (c.support >= 60 || c.heldTurn !== undefined))))
    .sort((a, b) => a.look.voteTurn - b.look.voteTurn || zoneValue(session, b.c.zoneId) - zoneValue(session, a.c.zoneId))
    .map(({ c }): GameCommand => ({ type: 'answer_campaign', zoneId: c.zoneId }));
  const last = game.turn > RULES.maxTurns - BOUGHT.lastTurns;
  return pressing.find(c => canSpare(session, c, urgent ? KEPT.answer : KEPT.second)
    && (last || (previewCommand(session, c).cost.eo ?? 0) <= zoneValue(session, zoneOf(c)) * BOUGHT.perPoint)) ?? null;
};

/** The one order that only this power has, when it helps. */
const ownOrder = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const me = game.playerFaction;
  const { economicOutput, influencePoints } = game.factions[me].resources;
  const zonesOf = (f: string): number => Object.values(game.zones).filter(z => z.controller === f).length;
  const [actionId, helps] = {
    usa: ['carrier_group', openFlashpoints(game).some(f => objectiveValue(game, me, f.zoneId) > 0)] as const,
    russia: ['ice_convoy', campaignsAgainst(game, me).reduce((sum, c) => sum + c.support, 0) >= 60] as const,
    china: ['silk_loan', economicOutput > 140 && influencePoints < 80] as const,
    // Ground first: only with influence left for a campaign order as well.
    eu: ['green_standard', influencePoints >= 32 && ['usa', 'russia', 'china'].some(f => zonesOf(f) > zonesOf(me) + 1)] as const,
  }[me as 'usa'];
  const order: GameCommand = { type: 'policy', actionId };
  return helps && legal(session, order) ? order : null;
};

const CROWDED = { from: 45, cost: 25 } as const;

/** `rich`: economy may pay for part of it. That comes after the projects, which need the last of the influence too. */
const bestCampaign = (session: GameSession, start: boolean, rich = false): GameCommand | null => {
  const { game } = session;
  const options = campaignOptions(game, game.playerFaction)
    .filter(o => o.check.ok && (rich || !o.check.cost.eo) && canSpare(session, { type: 'campaign', zoneId: o.zoneId }, KEPT.campaign));
  const running = options.find(o => o.support > 0);
  if (running) return { type: 'campaign', zoneId: running.zoneId };
  // One at a time, or more with influence to spare.
  const open = (game.campaigns ?? []).filter(c => c.by === game.playerFaction).length;
  const { influencePoints, economicOutput } = game.factions[game.playerFaction].resources;
  const purse = influencePoints + Math.max(0, economicOutput - KEPT.campaign) / SUPPORT.economyPerInfluence;
  if (!start || open >= 3 || purse < open * 40) return null;
  // Somebody else is further along there: the money would buy them a rival, and us a seat in the audience.
  const crowded = (zoneId: string): number => ((game.campaigns ?? []).some(c => c.zoneId === zoneId && c.support >= CROWDED.from) ? CROWDED.cost : 0);
  const [best] = options.sort((a, b) => zoneValue(session, b.zoneId) - crowded(b.zoneId) - zoneValue(session, a.zoneId) + crowded(a.zoneId));
  return best ? { type: 'campaign', zoneId: best.zoneId } : null;
};

/** From this turn on a power whose own goal is made of treaties collects them, while the odds are fair. */
const COLLECT = { fromTurn: 2, odds: 65, rival: 3 } as const;

/** Contracts for a power that wants to win by income: the two that pay for goods, once the first claims are made and while the odds are fair. */
const TRADE = { fromTurn: 9, odds: 65, kinds: ['resource_exchange'] } as const;

/** How near military supremacy has to be before a power arms for it, in percent of its own forces, and the first turn worth it. */
const ARM = { within: 22, fromTurn: 6 } as const;

/**
 * Works for the goal that is nearer for this power than for the others, for as long as it can still be reached: treaties, contracts and
 * forces take orders of their own. Zones are what it goes for anyway.
 */
const ownGoalOrder = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const me = game.playerFaction;
  // What it has told the world counts for more than what lies nearest.
  const own = ambitionOf(game, me)?.id ?? ownGoalOf(me);
  if (own !== 'diplomatic' && own !== 'military' && own !== 'economic') return null;
  if (game.turn < { diplomatic: COLLECT, military: ARM, economic: TRADE }[own].fromTurn) return null;
  const goal = goalProgress(session).find(g => g.type === own)!;
  if (!goal.reachable || goal.met) return null;
  if (own === 'military') {
    const force = (f: FactionId): number => forceStrength(game, f);
    const top = Math.max(...MAJOR_POWERS.filter(f => f !== me).map(force));
    if ((100 * top) / Math.max(1, force(me)) > 100 * needOf(game, me).militaryRivalShare + ARM.within) return null;
    return Object.keys(game.zones).filter(id => game.zones[id].controller === me)
      .map((zoneId): GameCommand => ({ type: 'build_unit', unitType: 'ground_forces', zoneId })).find(c => legal(session, c)) ?? null;
  }
  if (own === 'economic') {
    if ((game.usedThisTurn ?? []).some(key => key.startsWith(`${me}:deal_`))) return null;
    const [deal] = TRADE.kinds.flatMap(dealType => (Object.keys(game.factions) as FactionId[]).filter(f => f !== me)
      .map(partner => ({ order: { type: 'propose_deal', dealType, partner } as GameCommand, odds: dealOdds(game, me, dealType, partner).chance })))
      .filter(({ order, odds }) => odds >= TRADE.odds && legal(session, order)).sort((a, b) => b.odds - a.odds);
    return deal?.order ?? null;
  }
  // One a turn: a refusal costs an action, and there is ground to win as well.
  if ((game.usedThisTurn ?? []).some(key => key.startsWith(`${me}:propose_treaty`))) return null;
  // A treaty counts for both sides, so a great power that collects them as well gets none from here.
  const [best] = (Object.keys(game.factions) as FactionId[]).filter(f => f !== me && !(MAJOR_POWERS.includes(f) && newTreaties(game, f) >= COLLECT.rival))
    .map(target => ({ order: { type: 'policy', actionId: 'propose_treaty', target } as GameCommand, odds: treatyOdds(game, me, target).chance }))
    .filter(({ order, odds }) => odds >= COLLECT.odds && legal(session, order))
    .sort((a, b) => b.odds - a.odds);
  return best?.order ?? null;
};

/** Stops a rival whose clock is one turn from the end. Nothing else is worth more on that day. */
const objection = (session: GameSession): GameCommand | null => {
  const { game } = session;
  return MAJOR_POWERS.filter(f => f !== game.playerFaction && clockOf(game, f)?.left === 1)
    .map((target): GameCommand => ({ type: 'call_session', target })).find(c => legal(session, c)) ?? null;
};

/** Keeps the treaties that somebody still answers for, when influence is left over or the goal is made of them. */
const RENEW_FROM = 45;

const renewal = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const me = game.playerFaction;
  if ((ambitionOf(game, me)?.id ?? ownGoalOf(me)) !== 'diplomatic' && game.factions[me].resources.influencePoints < RENEW_FROM) return null;
  return treatiesOf(game, me).filter(t => t.turnsLeft !== null)
    .map((t): GameCommand => ({ type: 'renew_treaty', partner: t.partner, name: t.name })).find(c => legal(session, c)) ?? null;
};

/** With this much economy it pays for a free stage of a project before it starts another campaign. */
const STAGE_FROM = 170;

/** With this much economy it stops earning and starts spending. */
const SPEND_FROM = 190;

/** Economy that stays in the chest after a landmark: enough to pay for whatever cannot wait, and less of it when nothing better is left to do. */
const VANITY = { kept: 100, idle: 30, comesIn: 50, brimming: 250 } as const;

/** What it has to keep for the next stage of a grand project it has begun: half a palace is worth nothing, and an opera house can wait. */
const savedForStage = ({ game }: GameSession): number => Math.max(0, ...(game.grandProjects ?? [])
  .filter(p => !p.owner && (p.paid[game.playerFaction] ?? 0) > 0)
  .map(p => (grandProjectCost(game, game.playerFaction, p.id).eo ?? 0) - VANITY.comesIn));

/** One a turn, where it is safest, while the money for it has nothing better to do. */
const bestLandmark = (session: GameSession, kept: number): GameCommand | null => {
  const [zoneId] = landmarkSites(session.game, session.game.playerFaction);
  if (!zoneId) return null;
  const order: GameCommand = { type: 'zone_action', actionId: 'landmark', zoneId };
  return canSpare(session, order, Math.max(kept, savedForStage(session))) ? order : null;
};

/** Something for the sky while the money has nothing better to do: customers first, because they are cheap, then a launch. */
const bestSky = (session: GameSession, kept: number): GameCommand | null => {
  const { influencePoints } = session.game.factions[session.game.playerFaction].resources;
  const orders: GameCommand[] = [
    ...(influencePoints >= RENEW_FROM ? CLIENTS.map((partner): GameCommand => ({ type: 'space_offer', partner })) : []), { type: 'space_launch' },
  ];
  return orders.find(order => canSpare(session, order, Math.max(kept, savedForStage(session)))) ?? null;
};

const competentOrder = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const me = game.playerFaction;
  const res = game.factions[me].resources;

  // Before the campaigns, because both live on influence.
  const vote = objection(session) ?? bestAnswer(session, true) ?? renewal(session) ?? ownGoalOrder(session) ?? bestCampaign(session, false) ?? ownOrder(session);
  if (vote) return vote;
  const claim = bestClaim(session);
  if (claim) return claim;

  // A stage that takes no action is paid before the influence goes into the next speech, when there is money for both.
  const free = stageIsFree(game, me) && res.economicOutput >= STAGE_FROM ? bestFunding(session) : null;
  if (free) return free;
  // What comes in on top of a full chest is lost, so before it runs over the architects get a call.
  const spill = res.economicOutput >= VANITY.brimming ? bestSky(session, VANITY.kept) ?? bestLandmark(session, VANITY.kept) : null;
  if (spill) return spill;
  const campaign = bestCampaign(session, true);
  if (campaign) return campaign;
  // A zone won counts as much as a zone kept, and wins the argument for good. What is not urgent waits until that is under way.
  const answer = bestAnswer(session, false);
  if (answer) return answer;

  const funding = bestFunding(session);
  if (funding) return funding;
  const landmark = bestSky(session, VANITY.kept) ?? bestLandmark(session, VANITY.kept);
  if (landmark) return landmark;
  const bought = bestCampaign(session, false, true) ?? bestCampaign(session, true, true);
  if (bought) return bought;
  const contest = bestContest(session);
  if (contest) return contest;

  if (res.legitimacy > 45) {
    const attacks = Object.keys(game.zones)
      .filter(id => game.zones[id].controller && game.zones[id].controller !== me)
      .sort((a, b) => zoneValue(session, b) - zoneValue(session, a));
    for (const zoneId of attacks) {
      const order = { operation: 'invasion' as const, zoneId, unitIds: suggestForce(game, me, 'invasion', zoneId) };
      const preview = checkOperation(game, me, order);
      if (preview.ok && preview.odds >= 70) return { type: 'operation', ...order };
    }
  }

  const vanity = bestLandmark(session, VANITY.idle) ?? bestSky(session, VANITY.idle);
  if (vanity) return vanity;

  const partners = (Object.keys(game.factions) as FactionId[]).filter(f => f !== me);
  const treaties = partners
    .filter(f => game.relations.some(r => r.factions.includes(f) && r.factions.includes(me) && r.tensionLevel === 'cooperation'))
    .map((target): GameCommand => ({ type: 'policy', actionId: 'propose_treaty', target }));
  const treaty = treaties.find(c => legal(session, c));
  if (treaty && res.influencePoints >= 38) return treaty;

  const mine = Object.keys(game.zones).filter(id => game.zones[id].controller === me);
  // The first ventures pay well. After that the price is better spent elsewhere.
  const ventures = Object.keys(game.zones)
    .map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'invest', zoneId }))
    .filter(c => (previewCommand(session, c).cost.eo ?? 0) <= RULES.zoneActionCosts.invest.eo + 15 && game.turn <= 13);
  const byWorth = [...mine].sort((a, b) => zoneValue(session, b) - zoneValue(session, a));
  const others: GameCommand[] = [
    ...(res.economicOutput > 90 ? ventures : []),
    ...(res.economicOutput > 160
      ? mine.map((zoneId): GameCommand => ({ type: 'build_unit', unitType: 'ground_forces', zoneId }))
      : []),
    ...(res.economicOutput > SPEND_FROM ? [
      { type: 'policy', actionId: 'icebreaker_construction' } as GameCommand,
      ...byWorth.flatMap((zoneId): GameCommand[] => [
        { type: 'policy', actionId: 'resource_extraction', zoneId }, { type: 'policy', actionId: 'base_expansion', zoneId },
      ]),
      ...byWorth.map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'fortify', zoneId })),
    ] : [
      { type: 'policy', actionId: 'shipping_investment' } as GameCommand,
      ...byWorth.map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'extract', zoneId })),
    ]),
  ];
  return others.find(c => legal(session, c)) ?? null;
};

/** What takes money and no influence, the most useful first. */
const bestWorks = (session: GameSession): GameCommand | null => {
  const { zones, playerFaction } = session.game;
  const mine = Object.keys(zones).filter(id => zones[id].controller === playerFaction)
    .sort((a, b) => zoneValue(session, b) - zoneValue(session, a));
  return ([
    { type: 'policy', actionId: 'icebreaker_construction' },
    ...mine.flatMap((zoneId): GameCommand[] => [
      { type: 'policy', actionId: 'resource_extraction', zoneId }, { type: 'policy', actionId: 'base_expansion', zoneId },
    ]),
    ...mine.map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'fortify', zoneId })),
  ] as GameCommand[]).find(c => legal(session, c) && !previewCommand(session, c).cost.ip) ?? null;
};

/** What the next technology costs at most, kept back from two turns before the laboratory is free, by whoever has promised science. */
const LAB = { ip: 50, eo: 60, turns: 2 } as const;

/**
 * The order, or one that leaves the laboratory what it is waiting for: something large that only takes money, and otherwise something that
 * brings money. Digging for more with a full treasury is how it used to fill up.
 */
const sparingLab = (session: GameSession, order: GameCommand | null): GameCommand | null => {
  const { game, tech } = session;
  const me = game.playerFaction;
  const done = tech.researched.filter(id => TECH_TREE[id]?.tier === 3).length >= needOf(game, me).scientificTechs;
  if (!order || order.type === 'start_research' || done || ambitionOf(game, me)?.id !== 'scientific' || (tech.currentResearch && turnsLeft(tech) > LAB.turns)) return order;
  const { cost } = previewCommand(session, order);
  const { influencePoints, economicOutput } = game.factions[me].resources;
  if ((!cost.ip || influencePoints - cost.ip >= LAB.ip) && (!cost.eo || economicOutput - cost.eo >= LAB.eo)) return order;
  const spend = bestLandmark(session, LAB.eo) ?? (economicOutput > SPEND_FROM ? bestWorks(session) : null);
  return spend ?? Object.keys(game.zones).map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'extract', zoneId })).find(c => legal(session, c)) ?? null;
};

/** What a talk is worth to a peacemaker: the warmer the relation, the nearer the end of that work. */
const coldness = (game: GameSession['game'], me: FactionId, other: FactionId): number => {
  const relation = game.relations.find(r => r.factions.includes(me) && r.factions.includes(other))!;
  const level = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'].indexOf(relation.tensionLevel);
  return level * 50 + relation.tensionValue;
};

/** A friend this close to falling out needs a visit too. */
const WARM_UP = 78;
/** From here on it talks to the great powers before it does anything else. */
const PEACE_FROM = 4;

/** Talks with the great power that is furthest away while it can pay, and never asks anybody's people to vote. */
const peaceOrder = (session: GameSession): GameCommand | null => {
  const { game } = session;
  const me = game.playerFaction;
  const claim = bestClaim(session);
  if (game.turn < PEACE_FROM && claim) return claim;
  const cold = MAJOR_POWERS.filter(f => f !== me).map(f => ({ f, heat: coldness(game, me, f) }))
    .filter(({ heat }) => heat >= WARM_UP).sort((a, b) => b.heat - a.heat);
  for (const { f } of cold) {
    const talks: GameCommand[] = [
      ...(treatyOdds(game, me, f).chance >= 45 ? [{ type: 'policy', actionId: 'propose_treaty', target: f } as GameCommand] : []),
      ...Object.keys(game.zones).filter(id => game.zones[id].controller === f).map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'negotiate', zoneId })),
      { type: 'policy', actionId: 'arctic_council_motion', target: f },
    ];
    const order = talks.find(c => legal(session, c));
    if (order) return order;
  }
  return bestAnswer(session, true) ?? claim ?? renewal(session) ?? bestFunding(session)
    ?? Object.keys(game.zones).map((zoneId): GameCommand => ({ type: 'zone_action', actionId: 'extract', zoneId })).find(c => legal(session, c)) ?? null;
};

const takeTurn = (table: Table, bot: BotName, hook?: (s: GameSession) => void): void => {
  answerPrompts(table, plays(bot));
  const { game } = table.session;
  if (game.outcome) return;

  if (bot === 'claimer' && game.turn <= 2) {
    for (let claim = bestClaim(table.session); claim; claim = bestClaim(table.session)) if (!play(table, claim)) break;
  }
  if (plays(bot)) {
    const choices = ambitionChoices(table.session);
    // What lies nearest for this power, while there is room for a bad evening or two. Otherwise the first on the list.
    const own = choices.find(c => c.id === ownGoalOf(table.session.game.playerFaction) && !c.tight);
    const ambition = bot === 'peacemaker' ? choices.find(c => c.id === 'nobel_peace') : own ?? choices[0];
    if (ambition) play(table, { type: 'declare_ambition', ambition: ambition.id });
    const stand = bestStand(table.session);
    if (stand) play(table, stand);
    const answer = bestAnswerToRival(table.session);
    if (answer) play(table, answer);
    // A laboratory takes no action, only the influence that anything else would have used up first.
    const research = bot === 'competent' ? promised(table.session) : null;
    if (research?.type === 'start_research') play(table, research);
    const offer = bestOffer(table.session);
    if (offer) play(table, offer);
    if (table.session.game.outcome) return;
    // Whoever has promised science lets the line choose the technology. It knows the shortest way.
    if (!table.session.tech.currentResearch && ambitionOf(table.session.game, table.session.game.playerFaction)?.id !== 'scientific') {
      const next = RESEARCH_PATH.find(techId => TECH_TREE[techId] && legal(table.session, { type: 'start_research', techId }));
      if (next && game.turn > 2) play(table, { type: 'start_research', techId: next });
    }
    if (bot === 'competent' && !table.session.game.outcome) {
      const urgent = objection(table.session) ?? bestAnswer(table.session, true);
      if (urgent) play(table, urgent);
      const step = promised(table.session);
      if (step) play(table, step);
    }
    if (table.session.game.outcome) return;
    for (let i = 0; i < 8; i++) {
      const order = bot === 'peacemaker' ? peaceOrder(table.session) : sparingLab(table.session, competentOrder(table.session));
      if (!order || !play(table, order)) break;
    }
  }
  if (table.session.game.outcome) return;
  hook?.(table.session);
  play(table, { type: 'end_turn' });
};

/** Plays until the match ends, or until the given turn is reached. */
export const playMatch = (
  faction: FactionId, seed: number, bot: BotName,
  options: { untilTurn?: number; from?: GameSession; onTurn?: (s: GameSession) => void; difficulty?: DifficultyId } = {}
): MatchRun => {
  const table: Table = {
    session: options.from ?? createSession(faction, seed, { difficulty: options.difficulty }), events: [], problems: [], bought: { answers: 0, campaigns: 0 }, sessions: 0,
  };
  for (let i = 0; i < 30 && !table.session.game.outcome; i++) {
    if (options.untilTurn && table.session.game.turn >= options.untilTurn) break;
    options.onTurn?.(table.session);
    takeTurn(table, bot, (options as { beforeEnd?: (s: GameSession) => void }).beforeEnd);
  }
  return table;
};

