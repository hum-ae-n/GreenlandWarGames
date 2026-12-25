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
  baseIncome: { influence: 20, economy: 10 },
  /** Running a large realm costs a great power this much economy a turn for each zone beyond the free ones. */
  realm: { freeZones: 3, upkeep: 16 },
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
  /** An emergency session sets every running clock of one power back by a turn. */
  session: {
    ap: 1, ip: 25,
    /** Added for each session there has been about the same power. Delegates remember, and so do their hotels. */
    again: 15,
    /** Raw tension between the two. */
    tension: 6,
    /** Chance each turn that a rival who may and can calls one: on the last turn before a win, and before that. */
    chance: { last: 70, early: 25 },
  },
  buildAp: 1,
  moveAp: 1,
  operationAp: 1,
  invasionAp: 2,
  end: {
    hegemonicZones: 12,
    hegemonicTurns: 2,
    /** Before this turn nobody can win by holding ground. The first claims are free for all, and a flag rush should not decide a match. */
    hegemonicFromTurn: 8,
    economicIncome: 180,
    economicTurns: 3,
    diplomaticTreaties: 9,
    diplomaticTurns: 3,
    militaryRivalShare: 0.3,
    militaryTurns: 2,
    /** Before this turn nobody can win by force of numbers: the match has hardly unpacked. */
    militaryFromTurn: 8,
    scientificLegitimacy: 85,
    peaceTurns: 5,
    peaceFromTurn: 8,
    /** How many final-tier technologies the scientific goal needs. */
    scientificTechs: 2,
    /** Turns in a row with both. No early victory takes fewer than two, so that a countdown always comes first. */
    scientificTurns: 2,
    /**
     * Each great power has one early victory that is nearer for it than for the others, whoever plays it.
     * Only the threshold differs. Read the numbers of a power with endOf.
     */
    own: {
      usa: { goal: 'scientific', scientificTechs: 1, scientificTurns: 3 },
      russia: { goal: 'military', militaryRivalShare: 0.33 },
      china: { goal: 'economic', economicIncome: 130 },
      eu: { goal: 'diplomatic', diplomaticTreaties: 7 },
    },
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
    perZone: 16,
    /** Zones beyond this add nothing more. */
    zonesCounted: 9,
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
  treatyPoints: 10,
  /** Extra points for each zone held that the faction did not start with. */
  expansionPoints: 26,
  /** Support drifts back for a government under pressure: this much a turn while legitimacy is below the line. */
  legitimacyRecovery: { below: 40, perTurn: 1.5 },
  /** How much relations cool each turn. The closer to war, the harder both sides work to step back. */
  tensionCooling: { cooperation: 0, competition: 0, confrontation: 4, crisis: 10, conflict: 14 },
  nuclear: {
    /** Heat (see tensionHeat) at which each readiness level begins. */
    enter: { elevated: 90, defcon3: 150, defcon2: 195, defcon1: 230 },
    hysteresis: 10,
    /** A standoff is DEFCON 2 or worse. The first turn whose end may bring one, and its longest life in turns. */
    fromTurn: 3,
    maxTurns: 3,
    /** Turns after a standoff in which readiness stays below DEFCON 2, unless somebody orders a nuclear alert. */
    hotlineTurns: 6,
    /** Heat between the two sides when a standoff ends. */
    calmTo: 110,
    /** Legitimacy lost as each turn of it ends: this much on the first, twice that on the second, and so on. More at DEFCON 1. */
    toll: { perTurn: 2, atDefcon1: 2 },
    /** What it costs the player to step back. It always works. */
    stepBack: { influence: 20, legitimacy: 3 },
    /** What both sides lose when the Arctic Council has to end it after the last turn. */
    settlement: { influence: 30, legitimacy: 6 },
    /** Chance that the rival steps back first, for each turn that the player holds. It grows with every turn and under a shaky government. */
    blink: { usa: 25, russia: 20, china: 35, perTurn: 10, shaky: 15, shakyBelow: 40 },
    /** What the rival loses and the player wins then. */
    blinkPrize: { influence: 10, legitimacy: 5 },
    /** Chance of war for each turn in a row held at DEFCON 1. */
    warChancePerTurn: 10,
  },
} as const;

/** What a power has declared it wants to win by. Rivals do not research, so none of them declares 'scientific'. */
export type AmbitionId = 'hegemonic' | 'economic' | 'diplomatic' | 'military' | 'scientific' | 'nobel_peace';

export interface Ambition {
  id: AmbitionId;
  declaredTurn: number;
  /** How many of its three steps have been paid. */
  stepsDone: number;
  /** What the first two steps ask for, fixed on the day of the speech. The third is the goal itself. */
  marks?: [number, number];
}

declare module '../types/game' {
  interface GameState {
    /** Missing before the first declaration, and in matches saved before round 7. Read it with ambitionOf. */
    ambitions?: Partial<Record<FactionId, Ambition>>;
  }
}

/** Every number of a declared ambition. */
export const AMBITIONS = {
  /** The first turn on which the player can declare one, and on which end a rival may. */
  fromTurn: 7,
  /** On these turn ends one rival after the other declares. */
  lastTurn: 17,
  choices: 3,
  /**
   * What declaring a goal takes off it: a little of the threshold, and one turn of holding it (treaties: only the
   * threshold). The turns never go below two, because
   * then somebody could win without a countdown.
   */
  eases: { turns: 1, fewestTurns: 2, zones: 2, income: 5, treaties: 2, share: 0.07, legitimacy: 15 },
  /** What the three steps pay, each once: a third of the way, two thirds, and the day the clock starts. */
  steps: [{ influencePoints: 20 }, { economicOutput: 40 }, { influencePoints: 25 }],
  /** Support that each campaign order brings on top against a power whose declared goal is on the clock. */
  exposed: 10,
} as const;

export const ambitionOf = (state: Pick<GameState, 'ambitions'>, faction: FactionId): Ambition | undefined => state.ambitions?.[faction];

/** The goals of which one is nearer for some power. */
export type OwnGoal = 'military' | 'hegemonic' | 'economic' | 'diplomatic' | 'scientific';

/** The numbers an early victory is measured by. */
export interface EndNumbers {
  hegemonicZones: number;
  economicIncome: number;
  diplomaticTreaties: number;
  militaryRivalShare: number;
  scientificTechs: number;
  scientificTurns: number;
}

const OWN_ENDS: Partial<Record<FactionId, Partial<EndNumbers> & { goal: OwnGoal }>> = RULES.end.own;

/** The goal that is nearer for this power than for the others. */
export const ownGoalOf = (faction: FactionId): OwnGoal | undefined => OWN_ENDS[faction]?.goal;

/** What this power needs for each early victory. The only place to read a threshold that depends on who asks. */
export const endOf = (faction: FactionId): EndNumbers => {
  const { hegemonicZones, economicIncome, diplomaticTreaties, militaryRivalShare, scientificTechs, scientificTurns } = RULES.end;
  return { hegemonicZones, economicIncome, diplomaticTreaties, militaryRivalShare, scientificTechs, scientificTurns, ...OWN_ENDS[faction] };
};

/** Everything a power needs for each early victory, a declared ambition included. */
export interface EndNeeds extends EndNumbers {
  scientificLegitimacy: number;
  /** Turns in a row. Never fewer than two. */
  turns: Record<AmbitionId, number>;
}

/** What this power needs in this match. A threshold without the match is in endOf. */
export const needOf = (state: Pick<GameState, 'ambitions'>, faction: FactionId): EndNeeds => {
  const base = endOf(faction);
  const { hegemonicTurns, economicTurns, diplomaticTurns, militaryTurns, peaceTurns, scientificLegitimacy } = RULES.end;
  const need: EndNeeds = {
    ...base, scientificLegitimacy,
    turns: {
      hegemonic: hegemonicTurns, economic: economicTurns, diplomatic: diplomaticTurns, military: militaryTurns,
      scientific: base.scientificTurns, nobel_peace: peaceTurns,
    },
  };
  const id = ambitionOf(state, faction)?.id;
  if (!id) return need;
  const { turns, fewestTurns, zones, income, treaties, share, legitimacy } = AMBITIONS.eases;
  // Two treaties less are worth more than a turn less, and a family photograph takes its time anyway.
  if (id !== 'diplomatic') need.turns[id] = Math.max(Math.min(need.turns[id], fewestTurns), need.turns[id] - turns);
  switch (id) {
    case 'hegemonic': need.hegemonicZones -= zones; break;
    case 'economic': need.economicIncome -= income; break;
    case 'diplomatic': need.diplomaticTreaties -= treaties; break;
    case 'military': need.militaryRivalShare += share; break;
    case 'scientific': need.scientificLegitimacy -= legitimacy; break;
    // Peace has no threshold that could come down. Three friends are three friends.
    case 'nobel_peace': break;
  }
  need.scientificTurns = need.turns.scientific;
  return need;
};

declare module '../types/game' {
  interface GameState {
    actionPoints?: Partial<Record<FactionId, number>>;
    /** Keys of once-per-turn actions already used, cleared at the start of each turn. */
    usedThisTurn?: string[];
    /** What an order of this turn really cost, by the same key, where the price depends on the purse. Cleared with it. */
    paidThisTurn?: Record<string, ActionCost>;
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
  delete state.paidThisTurn;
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

/** Zones beyond those a great power runs for free. */
export const zonesTooMany = (state: GameState, faction: FactionId): number =>
  (MAJOR_FACTIONS.includes(faction)
    ? Math.max(0, Object.values(state.zones).filter(z => z.controller === faction).length - RULES.realm.freeZones) : 0);

/** Economy a power pays each turn to run its zones. */
export const realmUpkeep = (state: GameState, faction: FactionId): number => zonesTooMany(state, faction) * RULES.realm.upkeep;

export const isBlocked = (state: GameState, zoneId: string): boolean =>
  (state.blockedZones?.[zoneId] ?? 0) > 0;
