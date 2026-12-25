// Economics System - Trade deals, sanctions, and supply chains
import type { FactionId, GameState, MapZone, Resources } from '../types/game';
import { adjust } from './commands/effects';
import { createStartingSupplyChains, createStartingTradeDeals, DEAL_WORDS, LIFTED_WORDS } from './commands/economyData';
import { tickProjects } from './commands/projects';
import { emit } from './events';
import { routeIncome, shippingFactor } from './ice';
import { priceFactors, sanctionShame } from './modifiers';
import { random } from './rng';
import { RULES } from './rules';
import { standardFactor } from './signatures';
import { getTensionBetween, updateTension } from './state';
import { techBonuses } from './technology';
import type { TechBonuses } from './technology';
import { nextLine } from './treaties';

export { SANCTION_TEMPLATES, TRADE_DEAL_TEMPLATES } from './commands/economyData';

// Trade deal types
export type TradeDealType =
  | 'resource_exchange'      // Exchange oil/gas for economic output
  | 'shipping_rights'        // Access to shipping lanes
  | 'technology_sharing'     // Icebreaker tech, military tech
  | 'joint_development'      // Shared zone resource extraction
  | 'military_access'        // Base access agreement
  | 'energy_contract';       // Long-term energy supply

// Sanction types
export type SanctionType =
  | 'trade_embargo'          // Block all trade
  | 'sector_sanctions'       // Target specific sectors
  | 'financial_sanctions'    // Block financial transactions
  | 'technology_ban'         // No tech exports
  | 'shipping_ban';          // Block from shipping lanes

// Supply chain vulnerability
export type SupplyChainType =
  | 'energy_import'          // Dependent on energy imports
  | 'rare_earth_minerals'    // Electronics/military components
  | 'food_supplies'          // Arctic fishing
  | 'shipping_services'      // Need icebreakers/ports
  | 'military_equipment';    // Foreign military hardware

// Trade deal structure
export interface TradeDeal {
  id: string;
  type: TradeDealType;
  factions: [FactionId, FactionId];
  name: string;
  description: string;
  turnsRemaining: number;        // -1 for permanent
  effects: {
    faction1Gains: TradeEffect;
    faction2Gains: TradeEffect;
  };
  isActive: boolean;
  signedOnTurn: number;
}

export interface TradeEffect {
  economicOutput?: number;       // Per turn
  influencePoints?: number;      // Per turn
  icebreakerAccess?: boolean;    // Can use other's icebreakers
  zoneAccess?: string[];         // Access to zones
  militarySupport?: number;      // +readiness from ally
  tensionReduction?: number;     // Auto tension decrease
}

// Sanction structure
export interface Sanction {
  id: string;
  type: SanctionType;
  imposedBy: FactionId[];
  targetFaction: FactionId;
  name: string;
  description: string;
  turnsActive: number;
  effects: {
    economicPenalty: number;     // % reduction
    influencePenalty: number;    // Per turn loss
    tradeBanned: FactionId[];    // Can't trade with these
    techAccess: boolean;         // Can receive tech?
    legitimacyEffect: number;    // Per turn change
  };
  worldReaction: 'supported' | 'controversial' | 'opposed';
  /** Why a rival imposed it: something that happened in this match. */
  reason?: string;
  /** The last turn it is in force. Without it, it stays until it is lifted. */
  untilTurn?: number;
}

declare module '../types/game' {
  interface GameState {
    /** Deals signed on the desk and not yet in the books. An answer to an offer cannot reach the books by itself. */
    dealsToFile?: TradeDeal[];
  }
}

// Supply chain dependency
export interface SupplyChainDependency {
  type: SupplyChainType;
  faction: FactionId;
  dependsOn: FactionId[];
  vulnerabilityLevel: number;    // 0-100
  disrupted: boolean;
  economicImpact: number;        // Penalty when disrupted
}

// Economic state extension for GameState
export interface EconomicState {
  tradeDeals: TradeDeal[];
  activeSanctions: Sanction[];
  supplyChains: SupplyChainDependency[];
  marketPrices: {
    oil: number;                 // Price multiplier (1.0 = normal)
    gas: number;
    minerals: number;
    shipping: number;
  };
  globalTradeIndex: number;      // 0-100, affects all economies
}

// Initialize economic state
export const createInitialEconomicState = (): EconomicState => ({
  tradeDeals: createStartingTradeDeals(),
  activeSanctions: [],
  supplyChains: createStartingSupplyChains(),
  marketPrices: {
    oil: 1.0,
    gas: 1.0,
    minerals: 1.0,
    shipping: 1.0,
  },
  globalTradeIndex: 75,
});

export const isDealBetween = (deal: TradeDeal, a: FactionId, b: FactionId): boolean =>
  deal.isActive && deal.factions.includes(a) && deal.factions.includes(b);

/** Puts deals from the desk into the books. One of a kind for each pair, like everywhere else. */
export const fileDeals = (state: GameState, economics: EconomicState): void => {
  (state.dealsToFile ?? []).forEach(deal => {
    if (!economics.tradeDeals.some(d => d.type === deal.type && isDealBetween(d, ...deal.factions))) economics.tradeDeals.push(deal);
  });
  delete state.dealsToFile;
};

/** Every running deal of this power, those on their way to the books included. */
export const runningDeals = (state: GameState, economics: EconomicState, faction: FactionId): TradeDeal[] =>
  [...economics.tradeDeals, ...(state.dealsToFile ?? [])].filter(d => d.isActive && d.factions.includes(faction));

/** What a deal gives one side each turn, as resource changes. */
export const dealIncome = (deal: TradeDeal, faction: FactionId): Partial<Resources> => {
  const gains = deal.factions[0] === faction ? deal.effects.faction1Gains : deal.effects.faction2Gains;
  return {
    ...(gains.economicOutput ? { economicOutput: gains.economicOutput } : {}),
    ...(gains.influencePoints ? { influencePoints: gains.influencePoints } : {}),
    ...(gains.militarySupport ? { militaryReadiness: gains.militarySupport * 0.1 } : {}),
  };
};

/** How much a deal calms relations each turn. */
export const dealCalm = (deal: TradeDeal): number =>
  Math.max(deal.effects.faction1Gains.tensionReduction ?? 0, deal.effects.faction2Gains.tensionReduction ?? 0);

/** Losses that scale with the economy never push a poor faction to nothing, and never raise it either. */
const loseShare = (state: GameState, faction: FactionId, share: number): void => {
  const stock = state.factions[faction].resources.economicOutput;
  if (stock <= 10) return;
  state.factions[faction].resources.economicOutput = Math.max(10, stock - Math.round(stock * share));
};

/** What a power's income from its zones is multiplied by: its technologies, and a green standard set by someone else. */
interface ZoneFactors { extraction: number; shipping: number }

const zoneFactors = (state: GameState, faction: FactionId, tech: TechBonuses = techBonuses(state, faction)): ZoneFactors => {
  const standard = standardFactor(state, faction);
  return { extraction: (1 + tech.extraction / 100) * standard, shipping: (1 + tech.shipping / 100) * standard };
};

/** The same for one zone: ice stops its shipping, and an open route brings more of it. */
const factorsIn = (state: GameState, faction: FactionId, zone: MapZone, by: ZoneFactors): ZoneFactors =>
  ({ ...by, shipping: by.shipping * shippingFactor(state, faction, zone.id) });

/** Income from one zone at fixed prices. */
const zoneBase = (zone: MapZone, by: ZoneFactors): number =>
  (zone.resources.oil + zone.resources.gas) * 0.5 * by.extraction + zone.resources.shipping * 0.3 * by.shipping;

/** Income from one zone at today's market prices, on top of its base income. */
const zoneMarket = (zone: MapZone, prices: EconomicState['marketPrices'], by: ZoneFactors): number => {
  const { oil, gas, minerals, shipping } = zone.resources;
  return (oil * prices.oil * 0.5 + gas * prices.gas * 0.5 + minerals * prices.minerals * 0.3) * by.extraction +
    shipping * prices.shipping * 0.4 * by.shipping;
};

const zonesOf = (state: GameState, faction: FactionId): MapZone[] =>
  Object.values(state.zones).filter(zone => zone.controller === faction);

/** The part of the zones' income that does not follow the market. The turn pays it first. */
export const zoneBaseIncome = (state: GameState, faction: FactionId): number => {
  const by = zoneFactors(state, faction);
  return zonesOf(state, faction).reduce((sum, zone) => sum + zoneBase(zone, factorsIn(state, faction, zone, by)), 0);
};

const zoneMarketIncome = (state: GameState, prices: EconomicState['marketPrices'], faction: FactionId): number => {
  const by = zoneFactors(state, faction);
  return zonesOf(state, faction).reduce((sum, zone) => sum + zoneMarket(zone, prices, factorsIn(state, faction, zone, by)), 0);
};

/** All that a power's zones pay in a turn at these prices. Give `tech` to ask what other technologies would bring. */
export const zoneIncome = (
  state: GameState, prices: EconomicState['marketPrices'], faction: FactionId, tech?: TechBonuses,
): number => {
  const by = zoneFactors(state, faction, tech);
  return zonesOf(state, faction).reduce((sum, zone) => {
    const here = factorsIn(state, faction, zone, by);
    return sum + zoneBase(zone, here) + zoneMarket(zone, prices, here);
  }, 0);
};

/** Share of its economy that a power loses each turn while this chain is broken, 0 to 1. */
export const chainLoss = (
  state: GameState, chain: SupplyChainDependency, tech: TechBonuses = techBonuses(state, chain.faction),
): number =>
  (chain.economicImpact / 100) * (chain.vulnerabilityLevel / 100) * (1 - Math.min(90, tech.resilience) / 100);

/** A sanction with a date runs out by itself after its last turn: no order, no talks, and nobody is any calmer for it. */
const lapseSanctions = (state: GameState, economics: EconomicState): void => {
  const over = economics.activeSanctions.filter(s => s.untilTurn !== undefined && s.untilTurn <= state.turn);
  if (over.length === 0) return;
  economics.activeSanctions = economics.activeSanctions.filter(s => !over.includes(s));
  over.forEach(sanction => {
    const [actor] = sanction.imposedBy;
    const mine = [actor, sanction.targetFaction].includes(state.playerFaction);
    emit(state, {
      kind: 'sanction', actor, target: sanction.targetFaction, importance: mine ? 2 : 1,
      title: `${state.factions[actor].shortName} lets its ${sanction.name} run out`,
      text: `Nobody signed the extension.${mine ? ` ${nextLine(state, 'lifted', LIFTED_WORDS)}` : ''}`,
      data: { sanctionId: sanction.id, sanctionName: sanction.name, status: 'lifted' },
    });
  });
};

/** Deals, projects, sanctions, supply chains and market income. Once per turn; the engine applies caps after it. */
export const applyEconomicEffects = (state: GameState, economics: EconomicState): void => {
  fileDeals(state, economics);
  economics.tradeDeals.forEach(deal => {
    if (!deal.isActive) return;
    const [f1, f2] = deal.factions;
    adjust(state, f1, dealIncome(deal, f1));
    adjust(state, f2, dealIncome(deal, f2));
    const calm = dealCalm(deal);
    if (calm) updateTension(state, f1, f2, -calm);

    if (deal.turnsRemaining > 0) {
      deal.turnsRemaining--;
      if (deal.turnsRemaining === 0) {
        deal.isActive = false;
        if (deal.factions.includes(state.playerFaction)) {
          const partner = f1 === state.playerFaction ? f2 : f1;
          emit(state, {
            kind: 'deal', actor: state.playerFaction, target: partner, importance: 2,
            title: `${deal.name} has expired`,
            text: `Its payments stop. You can propose it again. ${nextLine(state, `ended ${deal.type}`, DEAL_WORDS[deal.type].ended)}`,
            data: { dealId: deal.id, dealName: deal.name, status: 'expired' },
          });
        }
      }
    }
  });

  tickProjects(state);

  economics.activeSanctions.forEach(sanction => {
    const target = sanction.targetFaction;
    loseShare(state, target, sanction.effects.economicPenalty / 100);
    adjust(state, target, {
      influencePoints: -sanction.effects.influencePenalty,
      legitimacy: sanction.effects.legitimacyEffect,
    });
    if (sanction.worldReaction === 'opposed')
      sanction.imposedBy.forEach(imposer => adjust(state, imposer, { legitimacy: -sanctionShame(state, 2) }));
    sanction.turnsActive++;
  });

  economics.supplyChains.forEach(chain => {
    chain.disrupted = chain.dependsOn.some(dep => {
      const level = getTensionBetween(state, chain.faction, dep)?.tensionLevel;
      return level === 'conflict' || level === 'crisis' || economics.activeSanctions.some(
        s => (s.targetFaction === chain.faction && s.imposedBy.includes(dep)) ||
          (s.targetFaction === dep && s.imposedBy.includes(chain.faction))
      );
    });
    if (chain.disrupted)
      loseShare(state, chain.faction, chainLoss(state, chain));
  });

  updateMarketPrices(state, economics);
  lapseSanctions(state, economics);

  (Object.keys(state.factions) as FactionId[]).forEach(id => {
    state.factions[id].resources.economicOutput +=
      Math.round(zoneMarketIncome(state, economics.marketPrices, id)) + routeIncome(state, id);
  });
};

/** This turn's gas demand, 0.9 to 1.1. Drawn from the match seed and the turn alone, so a forecast can know it. */
const gasDemand = (state: GameState): number => {
  const seed = (Math.imul(state.turn, 0x9e3779b1) ^ (state.rng?.seed ?? 1)) >>> 0;
  return 0.9 + random({ rng: { seed, cursor: seed, nextId: 1 } } as GameState) * 0.2;
};

// Update market prices based on game state
const updateMarketPrices = (state: GameState, economics: EconomicState): void => {
  // Base price is 1.0, varies based on supply/demand

  // Oil price affected by conflict and sanctions
  let oilPriceChange = 0;
  state.relations.forEach(rel => {
    if (rel.tensionLevel === 'conflict') oilPriceChange += 0.1;
    if (rel.tensionLevel === 'crisis') oilPriceChange += 0.05;
  });
  economics.activeSanctions.forEach(s => {
    if (['russia', 'usa', 'norway'].includes(s.targetFaction)) {
      oilPriceChange += 0.15;
    }
  });
  economics.marketPrices.oil = Math.max(0.5, Math.min(2.0, 1.0 + oilPriceChange));

  // Gas price follows oil but more volatile
  economics.marketPrices.gas = Math.max(0.4, Math.min(2.5,
    economics.marketPrices.oil * gasDemand(state)
  ));

  // Minerals price based on China's situation
  const chinaSanctioned = economics.activeSanctions.some(
    s => s.targetFaction === 'china'
  );
  economics.marketPrices.minerals = chinaSanctioned ? 1.5 : 1.0;

  // Shipping price based on ice extent and conflicts
  const iceModifier = (100 - state.globalIceExtent) / 100 * 0.3;
  const conflictModifier = state.relations.filter(
    r => r.tensionLevel === 'conflict' || r.tensionLevel === 'crisis'
  ).length * 0.1;
  economics.marketPrices.shipping = Math.max(0.5, Math.min(2.0,
    1.0 + iceModifier - conflictModifier
  ));

  // What a modifier says comes on top of the usual limits.
  const { fuel, rest } = priceFactors(state);
  const prices = economics.marketPrices;
  prices.oil *= fuel;
  prices.gas *= fuel;
  prices.minerals *= rest;
  prices.shipping *= rest;
};

/** The prices on the first day. Without a modifier they are the usual ones, so nothing changes. */
export const openMarket = (state: GameState, economics: EconomicState): void => {
  const { fuel, rest } = priceFactors(state);
  if (fuel !== 1 || rest !== 1) updateMarketPrices(state, economics);
};

// Get economic summary for a faction
export const getEconomicSummary = (
  state: GameState,
  economics: EconomicState,
  faction: FactionId
): {
  activeDeals: TradeDeal[];
  affectingSanctions: Sanction[];
  supplyChainRisks: SupplyChainDependency[];
  tradePartners: FactionId[];
  economicPower: number;
  vulnerabilityScore: number;
} => {
  const activeDeals = runningDeals(state, economics, faction);

  const affectingSanctions = economics.activeSanctions.filter(
    s => s.targetFaction === faction || s.imposedBy.includes(faction)
  );

  const supplyChainRisks = economics.supplyChains.filter(
    sc => sc.faction === faction && sc.vulnerabilityLevel > 50
  );

  const tradePartners = [...new Set(
    activeDeals.flatMap(d => d.factions).filter(f => f !== faction)
  )];

  // Calculate economic power (0-100)
  const baseEconomy = state.factions[faction].resources.economicOutput;
  const dealBonus = activeDeals.length * 5;
  const sanctionPenalty = affectingSanctions.filter(s => s.targetFaction === faction).length * 15;
  const economicPower = Math.max(0, Math.min(100,
    (baseEconomy / RULES.economyCap) * 100 + dealBonus - sanctionPenalty
  ));

  // Calculate vulnerability (0-100)
  const chainVulnerability = supplyChainRisks.reduce(
    (sum, sc) => sum + sc.vulnerabilityLevel, 0
  ) / Math.max(1, supplyChainRisks.length);
  const dealDependency = activeDeals.length > 5 ? 20 : 0;
  const vulnerabilityScore = Math.min(100, chainVulnerability + dealDependency);

  return {
    activeDeals,
    affectingSanctions,
    supplyChainRisks,
    tradePartners,
    economicPower,
    vulnerabilityScore,
  };
};
