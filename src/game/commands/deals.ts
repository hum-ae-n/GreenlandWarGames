import type { FactionId, GameState } from '../../types/game';
import { isDealBetween, runningDeals } from '../economics';
import type { EconomicState, Sanction, SanctionType, TradeDeal, TradeDealType } from '../economics';
import { emit } from '../events';
import { banned, sanctionEnds, sanctionShame, signingShift } from '../modifiers';
import { openOffers, withdrawOffer } from '../opportunities';
import { BROKEN_WORD } from '../reputation';
import type { OddsPart } from '../reputation';
import { chance, nextId } from '../rng';
import { canRepeat, markUsed, onceKey, pay, repeatPrice, RULES, wasUsed } from '../rules';
import type { ActionCost } from '../rules';
import type { CommandPreview } from '../session';
import { updateTension } from '../state';
import { techBonuses } from '../technology';
import { nextLine } from '../treaties';
import {
  calculateDealEffects, DEAL_WORDS, LIFTED_WORDS, SANCTION_TEMPLATES, SANCTION_WORDS, TRADE_DEAL_TEMPLATES,
} from './economyData';
import { affordable, describeTension, isHostile, refuse, relationOf, sentence, shortName, verdict } from './effects';

/** Trade deals and sanctions as contracts: priced, limited and with consequences. */

export const DEAL_TYPES = Object.keys(TRADE_DEAL_TEMPLATES) as TradeDealType[];
export const SANCTION_TYPES = Object.keys(SANCTION_TEMPLATES) as SanctionType[];

export const LIFT_TENSION = -15;

/** A deal can be renewed in this many last turns: the same price, the same odds, and the new term is added to the old one. */
export const DEAL_WINDOW = 2;

/** Tension added when a deal is cancelled. */
export const cancelTension = (deal: TradeDeal): number => (deal.type === 'military_access' ? 25 : 15);

/** An alliance and a people without a treasury do not sign trade contracts. */
export const TRADERS: FactionId[] = ['usa', 'russia', 'china', 'eu', 'canada', 'denmark', 'norway'];

/** What proposing it costs this power now. The second deal of a day is dearer than the first, for everybody. */
export const dealCost = (state: GameState, actor: FactionId, type: TradeDealType): ActionCost =>
  repeatPrice(state, actor, 'propose_deal', { ap: RULES.dealAp, ip: TRADE_DEAL_TEMPLATES[type].baseCost });
const sanctionCost = (state: GameState, type: SanctionType): ActionCost =>
  ({ ap: RULES.sanctionAp, legitimacy: sanctionShame(state, SANCTION_TEMPLATES[type].legitimacyCost) });

const dealKey = (actor: FactionId, type: TradeDealType, partner: FactionId): string =>
  onceKey(actor, `deal_${type}`, partner);
/** Tearing a deal up closes the subject for the day too, but it is no proposal and makes none dearer. */
const tornKey = (actor: FactionId, type: TradeDealType, partner: FactionId): string =>
  onceKey(actor, `torn_${type}`, partner);
const sanctionKey = (actor: FactionId, type: SanctionType, target: FactionId): string =>
  onceKey(actor, `sanction_${type}`, target);

const runningDeal = (state: GameState, economy: EconomicState, type: TradeDealType, a: FactionId, b: FactionId): TradeDeal | undefined =>
  runningDeals(state, economy, a).find(d => d.type === type && isDealBetween(d, a, b));

/** True in the last turns of a deal that has an end. */
export const canExtend = (deal: TradeDeal): boolean => deal.turnsRemaining > 0 && deal.turnsRemaining <= DEAL_WINDOW;

/** Chance that the partner signs, and what holds it back. */
export const dealOdds = (
  state: GameState, actor: FactionId, type: TradeDealType, partner: FactionId,
): { chance: number; reason: string; parts: OddsPart[] } => {
  const relation = relationOf(state, actor, partner);
  if (!relation) return { chance: 0, reason: 'There are no diplomatic relations.', parts: [] };
  const name = shortName(state, partner);
  let odds = { cooperation: 80, competition: 50, confrontation: 20, crisis: 5, conflict: 0 }[relation.tensionLevel];
  if (type === 'resource_exchange' || type === 'energy_contract') odds += 15;
  const rep = actor === state.playerFaction ? state.playerReputation : null;
  const parts: OddsPart[] = [
    { label: 'Your fair trade', points: rep ? Math.round((rep.economicFairness - 50) * 0.3) : 0 },
    { label: 'Broken agreements', points: rep ? -rep.treatiesBroken * BROKEN_WORD.deal : 0 },
    { label: 'Technology', points: techBonuses(state, actor).treaties },
    { label: 'Rules of this match', points: signingShift(state, actor, 'deal') },
  ].filter(part => part.points !== 0);
  odds = parts.reduce((sum, part) => sum + part.points, odds);
  return {
    chance: Math.max(0, Math.min(95, odds)),
    reason: isHostile(relation) ? `Relations with ${name} are too hostile.`
      : rep && rep.treatiesBroken > 1 ? `${name} remembers the agreements you broke.`
      : `${name} says the terms do not suit it now.`,
    parts,
  };
};

export const checkDeal = (
  state: GameState, economy: EconomicState, actor: FactionId, type: TradeDealType, partner: FactionId,
): CommandPreview => {
  const template = TRADE_DEAL_TEMPLATES[type];
  if (!template) return refuse({ ap: 0 }, 'Unknown deal.');
  const cost = dealCost(state, actor, type);
  const relation = relationOf(state, actor, partner);
  if (partner === actor || !relation || !TRADERS.includes(partner)) return refuse(cost, 'They do not sign trade deals.');
  const name = shortName(state, partner);
  const running = runningDeal(state, economy, type, actor, partner);
  if (running && !canExtend(running)) return refuse(cost, `You already have this deal with ${name}.${
    running.turnsRemaining > 0 ? ` It can be renewed in its last ${DEAL_WINDOW} turns.` : ''}`);
  if (economy.activeSanctions.some(s =>
    (s.targetFaction === partner && s.imposedBy.includes(actor)) ||
    (s.targetFaction === actor && s.imposedBy.includes(partner))))
    return refuse(cost, `Sanctions between you and ${name} rule it out.`);
  if (template.tensionRequirement === 'cooperation' && relation.tensionLevel !== 'cooperation')
    return refuse(cost, `Needs cooperation with ${name}. Relations are at ${relation.tensionLevel}.`);
  if ((template.tensionRequirement === 'competition' && isHostile(relation)) || relation.tensionLevel === 'conflict')
    return refuse(cost, `Relations with ${name} are too hostile.`);
  const legitimacy = state.factions[actor].resources.legitimacy;
  if (legitimacy < template.legitimacyRequired)
    return refuse(cost, `Needs ${template.legitimacyRequired} legitimacy, you have ${Math.floor(legitimacy)}.`);
  if (wasUsed(state, dealKey(actor, type, partner)) || wasUsed(state, tornKey(actor, type, partner))) return refuse(cost, `${name} will not discuss this again this turn.`);
  return verdict(cost, canRepeat(state, actor, 'propose_deal', cost));
};

/** A new contract, not yet in the books. */
export const draftDeal = (state: GameState, type: TradeDealType, from: FactionId, to: FactionId, reader: FactionId = from): TradeDeal => {
  const template = TRADE_DEAL_TEMPLATES[type];
  return {
    id: nextId(state, 'deal'),
    type,
    factions: [from, to],
    name: `${template.name} with ${shortName(state, reader === from ? to : from)}`,
    description: template.description,
    turnsRemaining: template.defaultDuration,
    effects: calculateDealEffects(type, from),
    isActive: true,
    signedOnTurn: state.turn,
  };
};

/** Takes deals that a rival has offered off the player's desk, and gives the rival its influence back. */
const dropOffers = (state: GameState, a: FactionId, b: FactionId, type?: TradeDealType): void => {
  const rival = a === state.playerFaction ? b : b === state.playerFaction ? a : null;
  if (!rival) return;
  openOffers(state).filter(o => o.kind === 'deal' && o.partner === rival).forEach(offer => {
    const answer = offer.options.flatMap(o => o.effects).find(e => e.kind === 'no_contract');
    if (answer?.kind !== 'no_contract' || (type && answer.type !== type)) return;
    withdrawOffer(state, offer);
    state.factions[rival].resources.influencePoints += answer.refund;
  });
};

export const performDeal = (
  state: GameState, economy: EconomicState, actor: FactionId, type: TradeDealType, partner: FactionId,
): void => {
  const template = TRADE_DEAL_TEMPLATES[type];
  const cost = dealCost(state, actor, type);
  const odds = dealOdds(state, actor, type, partner);
  const involvesPlayer = actor === state.playerFaction || partner === state.playerFaction;
  const base = { kind: 'deal' as const, actor, target: partner, importance: involvesPlayer ? 2 as const : 1 as const };
  markUsed(state, dealKey(actor, type, partner));

  if (!chance(state, odds.chance)) {
    pay(state, actor, { ap: cost.ap });
    emit(state, {
      ...base,
      title: `${shortName(state, partner)} turns down the ${template.name}`,
      text: `${odds.reason} The odds were ${odds.chance}%. No influence was spent.`,
      data: { dealName: template.name, status: 'refused' },
    });
    return;
  }

  pay(state, actor, cost);
  dropOffers(state, actor, partner, type);
  const running = runningDeal(state, economy, type, actor, partner);
  if (running) running.turnsRemaining += template.defaultDuration;
  const deal = running ?? draftDeal(state, type, actor, partner);
  if (!running) economy.tradeDeals.push(deal);
  const words = DEAL_WORDS[type];
  emit(state, {
    ...base,
    title: `${shortName(state, actor)} and ${shortName(state, partner)} ${running ? 'renew' : 'sign'} the ${template.name}`,
    text: `-${cost.ip} influence. ${deal.turnsRemaining > 0 ? `Runs for ${deal.turnsRemaining} turns.` : 'Runs until cancelled.'}${
      involvesPlayer ? ` ${running ? nextLine(state, `renewed ${type}`, words.renewed) : nextLine(state, `signed ${type}`, words.signed)}` : ''}`,
    data: { dealId: deal.id, dealName: deal.name, status: 'signed' },
  });
};

const FREE: ActionCost = { ap: 0 };

export const checkCancelDeal = (economy: EconomicState, actor: FactionId, dealId: string): CommandPreview => {
  const deal = economy.tradeDeals.find(d => d.id === dealId && d.isActive);
  if (!deal) return refuse(FREE, 'That deal is no longer running.');
  return deal.factions.includes(actor) ? { cost: FREE, ok: true } : refuse(FREE, 'You are not part of that deal.');
};

export const performCancelDeal = (state: GameState, economy: EconomicState, actor: FactionId, dealId: string): void => {
  const deal = economy.tradeDeals.find(d => d.id === dealId)!;
  const partner = deal.factions[0] === actor ? deal.factions[1] : deal.factions[0];
  const change = cancelTension(deal);
  deal.isActive = false;
  markUsed(state, tornKey(actor, deal.type, partner));
  updateTension(state, actor, partner, change);
  emit(state, {
    kind: 'deal', actor, target: partner, importance: 2,
    title: `${shortName(state, actor)} cancels the ${deal.name}`,
    text: sentence(describeTension(state, actor, partner, change)),
    data: { dealId, dealName: deal.name, status: 'cancelled' },
  });
};

export const checkSanction = (
  state: GameState, economy: EconomicState, actor: FactionId, type: SanctionType, target: FactionId,
): CommandPreview => {
  if (!SANCTION_TEMPLATES[type]) return refuse({ ap: 0 }, 'Unknown sanction.');
  const cost = sanctionCost(state, type);
  const relation = relationOf(state, actor, target);
  if (target === actor || !relation || !TRADERS.includes(target)) return refuse(cost, 'There is no trade to restrict.');
  const name = shortName(state, target);
  const rule = banned(state, actor, 'sanction');
  if (rule) return refuse(cost, rule);
  if (relation.tensionLevel === 'cooperation') return refuse(cost, `You are cooperating with ${name}.`);
  if (economy.activeSanctions.some(s => s.type === type && s.targetFaction === target && s.imposedBy.includes(actor)))
    return refuse(cost, `This sanction on ${name} is already in force.`);
  if (wasUsed(state, sanctionKey(actor, type, target))) return refuse(cost, 'Already decided this turn.');
  return affordable(state, actor, cost);
};

export const performSanction = (
  state: GameState, economy: EconomicState, actor: FactionId, type: SanctionType, target: FactionId,
  /** A rival says why, and for how long. The rules of the match may cut it shorter. */
  grounds?: { reason: string; untilTurn: number },
): void => {
  const template = SANCTION_TEMPLATES[type];
  const cost = sanctionCost(state, type);
  const standing = state.factions[target].resources.legitimacy;
  pay(state, actor, cost);
  markUsed(state, sanctionKey(actor, type, target));
  const untilTurn = sanctionEnds(state, grounds?.untilTurn);
  const until = untilTurn === undefined ? '' : untilTurn >= RULES.maxTurns ? 'the match' : `turn ${untilTurn}`;
  const sanction: Sanction = {
    id: nextId(state, 'sanction'),
    type,
    imposedBy: [actor],
    targetFaction: target,
    name: `${template.name} against ${shortName(state, target)}`,
    description: template.description,
    turnsActive: 0,
    effects: { ...template.effects, tradeBanned: [actor] },
    worldReaction: standing < 40 ? 'supported' : standing < 60 ? 'controversial' : 'opposed',
    ...(grounds ? { reason: grounds.reason } : {}),
    ...(untilTurn === undefined ? {} : { untilTurn }),
  };
  dropOffers(state, actor, target);
  economy.activeSanctions.push(sanction);
  updateTension(state, actor, target, template.tensionIncrease);
  emit(state, {
    kind: 'sanction', actor, target, importance: 2,
    title: `${shortName(state, actor)} imposes ${template.name.toLowerCase()} on ${shortName(state, target)}`,
    text: [
      ...(grounds ? [
        `${grounds.reason} ${shortName(state, target)} loses ${template.effects.economicPenalty}% of its economy a turn until the end of ${until}.`,
        sentence(describeTension(state, actor, target, template.tensionIncrease)),
      ] : [sentence(
        cost.legitimacy ? `-${cost.legitimacy} legitimacy` : '0 legitimacy lost, it being waiver season',
        describeTension(state, actor, target, template.tensionIncrease),
        `the world reaction is ${sanction.worldReaction}`,
      ), ...(until ? [`It runs out after ${until}. The waiver has a calendar.`] : [])]),
      ...([actor, target].includes(state.playerFaction) ? [nextLine(state, `sanction ${type}`, SANCTION_WORDS[type])] : []),
    ].join(' '),
    data: { sanctionId: sanction.id, sanctionName: sanction.name, status: 'imposed' },
  });
};

export const checkLiftSanction = (
  state: GameState, economy: EconomicState, actor: FactionId, sanctionId: string,
): CommandPreview => {
  const cost: ActionCost = { ap: RULES.sanctionAp };
  const sanction = economy.activeSanctions.find(s => s.id === sanctionId);
  if (!sanction) return refuse(cost, 'That sanction is no longer in force.');
  if (!sanction.imposedBy.includes(actor)) return refuse(cost, 'You did not impose this sanction.');
  return affordable(state, actor, cost);
};

export const performLiftSanction = (
  state: GameState, economy: EconomicState, actor: FactionId, sanctionId: string,
): void => {
  const sanction = economy.activeSanctions.find(s => s.id === sanctionId)!;
  pay(state, actor, { ap: RULES.sanctionAp });
  markUsed(state, sanctionKey(actor, sanction.type, sanction.targetFaction));
  sanction.imposedBy = sanction.imposedBy.filter(f => f !== actor);
  if (sanction.imposedBy.length === 0)
    economy.activeSanctions = economy.activeSanctions.filter(s => s.id !== sanctionId);
  updateTension(state, actor, sanction.targetFaction, LIFT_TENSION);
  emit(state, {
    kind: 'sanction', actor, target: sanction.targetFaction, importance: 2,
    title: `${shortName(state, actor)} lifts the ${sanction.name}`,
    text: `${sentence(describeTension(state, actor, sanction.targetFaction, LIFT_TENSION))}${
      [actor, sanction.targetFaction].includes(state.playerFaction) ? ` ${nextLine(state, 'lifted', LIFTED_WORDS)}` : ''}`,
    data: { sanctionId, sanctionName: sanction.name, status: 'lifted' },
  });
};
