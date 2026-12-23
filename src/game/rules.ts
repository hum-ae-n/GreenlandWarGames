import type { FactionId, GameState } from '../types/game';
import { actionsPerTurn } from './modifiers';

/** Every tunable number that more than one module needs. Change balance here, not in code. */

export type ZoneActionId =
  | 'claim' | 'explore' | 'fortify' | 'extract' | 'toll' | 'negotiate'
  | 'invest' | 'pressure' | 'patrol' | 'intel';

/** The four powers that build grand projects and contest zones. Kept here because this file needs nothing but the match modifiers. */
export const MAJOR_FACTIONS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

export interface ActionCost {
  /** Action points. */
  ap: number;
  /** Influence points. */
  ip?: number;
  /** Economic output. */
  eo?: number;
  legitimacy?: number;
}

export const RULES = {
  maxTurns: 20,
  actionPoints: 3,
  influenceCap: 200,
  economyCap: 300,
  /** Every faction receives this each turn, before zones, deals and technology. */
  baseIncome: { influence: 15, economy: 10 },
  zoneActionCosts: {
    claim: { ap: 1, ip: 25 },
    explore: { ap: 1, eo: 20 },
    fortify: { ap: 1, eo: 30 },
    extract: { ap: 1 },
    toll: { ap: 1 },
    negotiate: { ap: 1, ip: 15 },
    invest: { ap: 1, eo: 40 },
    pressure: { ap: 1, ip: 20 },
    patrol: { ap: 1, eo: 15 },
    intel: { ap: 1, ip: 10 },
  } satisfies Record<ZoneActionId, ActionCost>,
  policyAp: 1,
  dealAp: 1,
  sanctionAp: 1,
  buildAp: 1,
  moveAp: 1,
  operationAp: 1,
  invasionAp: 2,
  end: {
    hegemonicZones: 13,
    hegemonicTurns: 2,
    economicIncome: 230,
    economicTurns: 3,
    diplomaticTreaties: 10,
    diplomaticTurns: 3,
    militaryRivalShare: 0.35,
    militaryTurns: 2,
    scientificLegitimacy: 80,
    peaceTurns: 5,
    peaceFromTurn: 8,
    /** How many final-tier technologies the scientific goal needs. */
    scientificTechs: 2,
  },
  /** Chances are percentages per turn. */
  events: {
    /** Turns before the same crisis, find or storm can come back. */
    cooldownTurns: 5,
    /** World events: chance of one in a turn, of a second after it, and turns before one can return. */
    worldChance: 61,
    secondWorldChance: 36,
    worldCooldownTurns: 8,
    crisisFromTurn: 3,
    crisisChance: 30,
    discoveryChance: 15,
    environmentChance: 20,
  },
  /** Large works paid for in stages. */
  grandProjects: {
    /** The turns on which a wave opens, and how many projects each brings. */
    waves: [3, 7, 12],
    perWave: 2,
    /** Economy added to the price of a stage for each zone the builder holds. A large realm builds dearer. */
    perZone: 12,
    /** Zones beyond this add nothing more. */
    zonesCounted: 10,
    /** Share of the money that comes back to those who lose the race. */
    refundShare: 0.5,
  },
  /** Contested objectives. */
  flashpoints: {
    fromTurn: 5,
    /** Shortest and longest countdown. */
    turns: [3, 4],
    /** Chance each turn of a new one while none is open. The first always comes. */
    chance: 80,
    /** What each power scores in the zone when a turn ends. */
    score: { control: 3, unit: 1, maxUnits: 3, presence: 2, venture: 2 },
    /** Victory points for the winner. */
    points: 25,
  },
  crises: {
    /** Influence for putting an answer off the first time. The same again is added each time after. */
    deferCost: 10,
  },
  /** Time-limited offers to the player. */
  opportunities: {
    fromTurn: 4,
    maxOpen: 2,
    /** Turns an offer can be taken. */
    turns: 2,
    /** Chance each turn of a new offer when none, or one, is still open. The first always comes. */
    chanceWhenNone: 90,
    chanceWhenOne: 20,
  },
  /** Announced attacks on the player. */
  threats: {
    /** Chance that an announced attack was a bluff. */
    bluffChance: 10,
    /** Tension that gathering for an attack causes, in stored points. */
    tension: 12,
    /** Odds a rival still accepts for an attack it has announced, below what it wanted when it planned. */
    oddsSlack: 3,
  },
  /** Points for each treaty signed during the match and still in good standing. */
  treatyPoints: 6,
  /** Extra points for each zone held that the faction did not start with. */
  expansionPoints: 15,
  /** Support drifts back for a government under pressure: this much a turn while legitimacy is below the line. */
  legitimacyRecovery: { below: 40, perTurn: 1.5 },
  /** How much relations cool each turn. The closer to war, the harder both sides work to step back. */
  tensionCooling: { cooperation: 0, competition: 0, confrontation: 3, crisis: 7, conflict: 11 },
  nuclear: {
    /** Heat (see tensionHeat) at which each readiness level begins. */
    enter: { elevated: 90, defcon3: 150, defcon2: 195, defcon1: 230 },
    hysteresis: 10,
    /** Legitimacy lost every turn at each level: the stated price of brinkmanship. */
    legitimacyPerTurn: { defcon2: 2, defcon1: 4 },
    deescalateChance: 65,
    deescalateRelief: 50,
    /** At DEFCON 1, each turn in a row without trying to back down after the first adds this chance of war. */
    warChancePerTurn: 25,
  },
} as const;

declare module '../types/game' {
  interface GameState {
    actionPoints?: Partial<Record<FactionId, number>>;
    /** Keys of once-per-turn actions already used, cleared at the start of each turn. */
    usedThisTurn?: string[];
    /** Zones closed by weather: turns left. No operation, move or claim there. */
    blockedZones?: Record<string, number>;
    /** The last turn on which a power has an extra action point, won in a contested zone. */
    extraActionUntil?: Partial<Record<FactionId, number>>;
  }
}

export interface Check {
  ok: boolean;
  /** Plain sentence for the player when ok is false. */
  reason?: string;
}

/** Action points a power starts this turn with: three, or what a modifier says, one more with the polar research city, one more from a prize. */
export const apAllowance = (state: GameState, faction: FactionId): number =>
  actionsPerTurn(state, RULES.actionPoints)
  + (state.grandProjects?.some(p => p.id === 'research_city' && p.owner === faction) ? 1 : 0)
  + ((state.extraActionUntil?.[faction] ?? 0) >= state.turn ? 1 : 0);

export const apOf = (state: GameState, faction: FactionId): number =>
  state.actionPoints?.[faction] ?? apAllowance(state, faction);

export const refreshActionPoints = (state: GameState): void => {
  state.actionPoints = {};
  state.usedThisTurn = [];
};

export const canPay = (state: GameState, faction: FactionId, cost: ActionCost): Check => {
  const res = state.factions[faction].resources;
  if (apOf(state, faction) < cost.ap) return { ok: false, reason: 'No action points left this turn.' };
  if (cost.ip && res.influencePoints < cost.ip)
    return { ok: false, reason: `Needs ${cost.ip} influence, you have ${Math.floor(res.influencePoints)}.` };
  if (cost.eo && res.economicOutput < cost.eo)
    return { ok: false, reason: `Needs ${cost.eo} economy, you have ${Math.floor(res.economicOutput)}.` };
  // At 0 the government falls, so the last point cannot be spent.
  if (cost.legitimacy && res.legitimacy <= cost.legitimacy)
    return { ok: false, reason: `Costs ${cost.legitimacy} legitimacy, you have only ${Math.floor(res.legitimacy)}.` };
  return { ok: true };
};

/** Call canPay first. */
export const pay = (state: GameState, faction: FactionId, cost: ActionCost): void => {
  const res = state.factions[faction].resources;
  state.actionPoints = { ...state.actionPoints, [faction]: apOf(state, faction) - cost.ap };
  res.influencePoints -= cost.ip ?? 0;
  res.economicOutput -= cost.eo ?? 0;
  res.legitimacy -= cost.legitimacy ?? 0;
};

export const onceKey = (faction: FactionId, actionId: string, subject: string): string =>
  `${faction}:${actionId}:${subject}`;

export const wasUsed = (state: GameState, key: string): boolean => (state.usedThisTurn ?? []).includes(key);

export const markUsed = (state: GameState, key: string): void => {
  (state.usedThisTurn ??= []).push(key);
};

export const isBlocked = (state: GameState, zoneId: string): boolean =>
  (state.blockedZones?.[zoneId] ?? 0) > 0;
