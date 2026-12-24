import type { FactionId, GameState } from '../../types/game';
import type { EconomicState, Sanction, SanctionType, TradeDeal, TradeDealType } from '../economics';
import { emit } from '../events';
import { banned, signingShift } from '../modifiers';
import { BROKEN_WORD } from '../reputation';
import type { OddsPart } from '../reputation';
import { chance, nextId } from '../rng';
import { markUsed, onceKey, pay, RULES, wasUsed } from '../rules';
import type { ActionCost } from '../rules';
import type { CommandPreview } from '../session';
import { updateTension } from '../state';
import { techBonuses } from '../technology';
import { calculateDealEffects, SANCTION_TEMPLATES, TRADE_DEAL_TEMPLATES } from './economyData';
import { affordable, describeTension, isHostile, refuse, relationOf, sentence, shortName } from './effects';

/** Trade deals and sanctions as contracts: priced, limited and with consequences. */

export const DEAL_TYPES = Object.keys(TRADE_DEAL_TEMPLATES) as TradeDealType[];
export const SANCTION_TYPES = Object.keys(SANCTION_TEMPLATES) as SanctionType[];

export const LIFT_TENSION = -15;

/** Tension added when a deal is cancelled. */
export const cancelTension = (deal: TradeDeal): number => (deal.type === 'military_access' ? 25 : 15);

/** An alliance and a people without a treasury do not sign trade contracts. */
export const TRADERS: FactionId[] = ['usa', 'russia', 'china', 'eu', 'canada', 'denmark', 'norway'];

const dealCost = (type: TradeDealType): ActionCost => ({ ap: RULES.dealAp, ip: TRADE_DEAL_TEMPLATES[type].baseCost });
const sanctionCost = (type: SanctionType): ActionCost =>
  ({ ap: RULES.sanctionAp, legitimacy: SANCTION_TEMPLATES[type].legitimacyCost });

const dealKey = (actor: FactionId, type: TradeDealType, partner: FactionId): string =>
  onceKey(actor, `deal_${type}`, partner);
const sanctionKey = (actor: FactionId, type: SanctionType, target: FactionId): string =>
  onceKey(actor, `sanction_${type}`, target);

const isBetween = (deal: TradeDeal, a: FactionId, b: FactionId): boolean =>
  deal.factions.includes(a) && deal.factions.includes(b);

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
  const cost = dealCost(type);
  const relation = relationOf(state, actor, partner);
  if (partner === actor || !relation || !TRADERS.includes(partner)) return refuse(cost, 'They do not sign trade deals.');
  const name = shortName(state, partner);
  if (economy.tradeDeals.some(d => d.isActive && d.type === type && isBetween(d, actor, partner)))
    return refuse(cost, `You already have this deal with ${name}.`);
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
  if (wasUsed(state, dealKey(actor, type, partner))) return refuse(cost, `${name} will not discuss this again this turn.`);
  return affordable(state, actor, cost);
};

export const performDeal = (
  state: GameState, economy: EconomicState, actor: FactionId, type: TradeDealType, partner: FactionId,
): void => {
  const template = TRADE_DEAL_TEMPLATES[type];
  const cost = dealCost(type);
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
  const deal: TradeDeal = {
    id: nextId(state, 'deal'),
    type,
    factions: [actor, partner],
    name: `${template.name} with ${shortName(state, partner)}`,
    description: template.description,
    turnsRemaining: template.defaultDuration,
    effects: calculateDealEffects(type, actor),
    isActive: true,
    signedOnTurn: state.turn,
  };
  economy.tradeDeals.push(deal);
  emit(state, {
    ...base,
    title: `${shortName(state, actor)} and ${shortName(state, partner)} sign the ${template.name}`,
    text: `-${cost.ip} influence. ${deal.turnsRemaining > 0 ? `Runs for ${deal.turnsRemaining} turns.` : 'Runs until cancelled.'}`,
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
  markUsed(state, dealKey(actor, deal.type, partner));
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
  const cost = sanctionCost(type);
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
): void => {
  const template = SANCTION_TEMPLATES[type];
  const cost = sanctionCost(type);
  const standing = state.factions[target].resources.legitimacy;
  pay(state, actor, cost);
  markUsed(state, sanctionKey(actor, type, target));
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
  };
  economy.activeSanctions.push(sanction);
  updateTension(state, actor, target, template.tensionIncrease);
  emit(state, {
    kind: 'sanction', actor, target, importance: 2,
    title: `${shortName(state, actor)} imposes ${template.name.toLowerCase()} on ${shortName(state, target)}`,
    text: sentence(
      `-${cost.legitimacy} legitimacy`,
      describeTension(state, actor, target, template.tensionIncrease),
      `the world reaction is ${sanction.worldReaction}`,
    ),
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
    text: sentence(describeTension(state, actor, sanction.targetFaction, LIFT_TENSION)),
    data: { sanctionId, sanctionName: sanction.name, status: 'lifted' },
  });
};
