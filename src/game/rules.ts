import type { FactionId, GameState } from '../types/game';
import { extraActionOf, longerClock, upkeepFactor } from './difficulty';
import type { LevelView } from './difficulty';
import { actionsPerTurn } from './modifiers';

/** Every tunable number that more than one module needs. Change balance here, not in code. */

export type ZoneActionId =
  | 'claim' | 'explore' | 'fortify' | 'extract' | 'toll' | 'negotiate'
  | 'invest' | 'pressure' | 'patrol' | 'intel' | 'landmark';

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
    landmark: { ap: 1, eo: 90 },
  } satisfies Record<ZoneActionId, ActionCost>,
  /**
   * The same kind of order again in the same turn costs this share of its usual price more for each one before it, whoever gives it.
   * Claims, campaigns and answers to votes have prices of their own that rise.
   */
  repeats: { build_unit: 0.5, propose_treaty: 0.5, negotiate: 0.5, arctic_council_motion: 0.5, propose_deal: 0.5 },
  /**
   * Large, useless buildings that count for whoever holds their zone. The first costs what zoneActionCosts says, each one a power
   * has built makes its next one `dearer`, and none costs more than `most`, which a full treasury can pay.
   */
  landmarks: { fromTurn: 4, dearer: 60, most: 270, points: 14 },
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
    /**
     * No clock of an early victory starts before this turn. The first claims, treaties and forces are there for the taking,
     * and whoever is quickest off the mark should not end the match while the others are still unpacking.
     */
    fromTurn: 12,
    hegemonicZones: 9,
    hegemonicTurns: 2,
    economicIncome: 160,
    economicTurns: 3,
    diplomaticTreaties: 10,
    diplomaticTurns: 3,
    militaryRivalShare: 0.3,
    militaryTurns: 4,
    scientificLegitimacy: 93,
    peaceTurns: 4,
    /** How many final-tier technologies the scientific goal needs. */
    scientificTechs: 2,
    /** Turns in a row with both. No early victory takes fewer than two, so that a countdown always comes first. */
    scientificTurns: 2,
    /**
     * Each great power has one early victory that is nearer for it than for the others, whoever plays it.
     * Only the threshold differs. Read the numbers of a power with endOf.
     */
    own: {
      usa: { goal: 'scientific', scientificTechs: 1, scientificTurns: 6 },
      russia: { goal: 'military', militaryRivalShare: 0.35 },
      china: { goal: 'economic', economicIncome: 155 },
      eu: { goal: 'diplomatic', diplomaticTreaties: 9 },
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
    perZone: 13,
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
    /** Chance that an attack was a bluff, for plans saved before there were ultimatums. */
    bluffChance: 10,
    /**
     * Chance that a new one is. The weaker the hand, the likelier: `perPoint` for each point that its odds of winning are below `sureAt`.
     * Some capitals like the sound of their own deadlines, and `spread` is what the day adds: a tired general, an election.
     */
    bluff: { base: 25, own: { usa: 7, russia: -6, china: 0, eu: 7 }, sureAt: 84, perPoint: 0.6, spread: [-12, 30], least: 10, most: 65 },
    /** Of the attacks that are meant, so many come when the player does nothing, in percent. Votes, weather and other wars stop the rest. */
    steady: 97,
    /** The likelihood shown while the rival would think better of it as things stand. */
    nearlyOff: 5,
    /**
     * The sum a rival asks for: so much for each point that the zone is worth, times its greed of the day in percent, never more than the
     * player has. When the purse holds less than `share` of that sum it rather asks for something else.
     */
    tribute: { economy: 1.15, influence: 0.8, greed: [115, 250], share: 0.7, least: 10 },
    /** Calling a bluff: influence for it, legitimacy the rival loses if it was one, and what the player gains by it. */
    call: { price: 15, shame: 12, applause: { influence: 25, legitimacy: 5 } },
    /** Turns a promised zone is left alone, this one included, and turns a rival that has been paid or caught stays away. */
    promiseTurns: 4,
    paidRest: 3,
    /** How much worse its odds may get, and how much calmer relations, before a rival whose bluff was called wrongly turns back. */
    firm: { oddsSlack: 14, calm: 24 },
    /** Turns from the day one is settled, that day included, on which nobody announces another. A crisis every turn is only noise. */
    rest: 2,
    /** Tension that gathering for an attack causes, in stored points. */
    tension: 12,
    /** How much worse odds than usual it accepts for an ultimatum: the letter may do the work. A weak hand is a bluff more often. */
    nerve: 16,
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
   * What declaring a goal takes off it: a little of the threshold, and one turn of holding it. The turns never go below two,
   * because then somebody could win without a countdown.
   */
  eases: { turns: 1, fewestTurns: 2, zones: 2, income: 20, treaties: 1, share: 0.07, legitimacy: 5 },
  /**
   * Whoever has declared Arctic Peace is taken at its word: whatever calms its relations with another great power, an order or a quiet
   * turn, counts this many times. What heats them up counts as ever. The further from its rivals a power starts, the more its
   * handshake is worth: nobody films the one that everybody expected.
   */
  peaceTalks: { usa: 2, russia: 2, china: 1.4, eu: 2 },
  /** What the three steps pay, each once: a third of the way, two thirds, and the day the clock starts. */
  steps: [{ influencePoints: 20 }, { economicOutput: 40 }, { influencePoints: 25 }],
  /** Support that each campaign order brings on top against a power whose declared goal is on the clock. */
  exposed: 10,
} as const;

/** How many times a calming step counts for this power once it has declared Arctic Peace. */
export const peaceTalksOf = (faction: FactionId): number =>
  (AMBITIONS.peaceTalks as Partial<Record<FactionId, number>>)[faction] ?? 1;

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

/** The part of a match that decides what a power needs. An empty one gives the numbers before anybody has chosen anything. */
export type NeedView = LevelView & Partial<Pick<GameState, 'ambitions'>>;

/** What this power needs in this match. A threshold without the match is in endOf. */
export const needOf = (state: NeedView, faction: FactionId): EndNeeds => {
  const base = endOf(faction);
  const { hegemonicTurns, economicTurns, diplomaticTurns, militaryTurns, peaceTurns, scientificLegitimacy } = RULES.end;
  const need: EndNeeds = {
    ...base, scientificLegitimacy,
    turns: {
      hegemonic: hegemonicTurns, economic: economicTurns, diplomatic: diplomaticTurns, military: militaryTurns,
      scientific: base.scientificTurns, nobel_peace: peaceTurns,
    },
  };
  const more = longerClock(state, faction);
  if (more > 0) {
    for (const goal of Object.keys(need.turns) as AmbitionId[]) need.turns[goal] += more;
    need.scientificTurns = need.turns.scientific;
  }
  const id = ambitionOf(state, faction)?.id;
  if (!id) return need;
  const { turns, fewestTurns, zones, income, treaties, share, legitimacy } = AMBITIONS.eases;
  need.turns[id] = Math.max(Math.min(need.turns[id], fewestTurns), need.turns[id] - turns);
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
    /** What an order of this turn really cost, by the same key, where the price depends on the purse or on what came before. Cleared with it. */
    paidThisTurn?: Record<string, ActionCost>;
    /** Zones the player has promised to leave alone, to whom, and the last turn of it. */
    promises?: { zoneId: string; to: FactionId; untilTurn: number }[];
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

/** Action points a power starts this turn with: three, or what a modifier says, one more with the polar research city, one more from a prize, and a rival now and then one from the level. */
export const apAllowance = (state: GameState, faction: FactionId): number =>
  actionsPerTurn(state, RULES.actionPoints)
  + (state.grandProjects?.some(p => p.id === 'research_city' && p.owner === faction) ? 1 : 0)
  + ((state.extraActionUntil?.[faction] ?? 0) >= state.turn ? 1 : 0) + extraActionOf(state, faction);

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

/** Keeps the bill of an order. Afterwards nobody can tell from the next price what this one cost. */
export const keepBill = (state: GameState, key: string, cost: ActionCost): void => {
  (state.paidThisTurn ??= {})[key] = cost;
};

/** The orders that get dearer when a power gives them again in the same turn. */
export type RepeatKind = keyof typeof RULES.repeats;

const isRepeatKind = (kind: string): kind is RepeatKind => Object.prototype.hasOwnProperty.call(RULES.repeats, kind);

/** How the key of an order of this kind begins, and what one of them is called. */
const REPEATED: Record<RepeatKind, { key: string; noun: string; quip: string }> = {
  build_unit: { key: 'build_unit', noun: 'unit', quip: 'overtime included' },
  propose_treaty: { key: 'propose_treaty', noun: 'treaty', quip: 'ink included' },
  negotiate: { key: 'zone_negotiate', noun: 'round of talks', quip: 'same biscuits' },
  arctic_council_motion: { key: 'arctic_council_motion', noun: 'motion', quip: 'the interpreters insist' },
  propose_deal: { key: 'deal_', noun: 'deal', quip: 'lawyers included' },
};

/** How many orders of this kind the power has given this turn. Kinds: 'build_unit', 'propose_treaty', 'negotiate', 'arctic_council_motion', 'propose_deal'. */
export const repeatsOf = (state: GameState, faction: FactionId, kind: string): number => {
  if (!isRepeatKind(kind)) return 0;
  const start = `${faction}:${REPEATED[kind].key}`;
  return (state.usedThisTurn ?? []).filter(key => key.startsWith(start)).length;
};

/** What the next order of this kind costs, in shares of its usual price. */
const repeatFactor = (state: GameState, faction: FactionId, kind: string): number =>
  (isRepeatKind(kind) ? 1 + RULES.repeats[kind] * repeatsOf(state, faction, kind) : 1);

/** The usual price of an order, raised for each one of its kind that the power has already given this turn. An action is an action. */
export const repeatPrice = (state: GameState, faction: FactionId, kind: string, usual: ActionCost): ActionCost => {
  const factor = repeatFactor(state, faction, kind);
  if (factor === 1) return usual;
  return {
    ...usual,
    ...(usual.ip ? { ip: Math.round(usual.ip * factor) } : {}),
    ...(usual.eo ? { eo: Math.round(usual.eo * factor) } : {}),
  };
};

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];

/** Why the next order of this kind is dearer than the last one. Null for the first of a turn. */
export const repeatNote = (state: GameState, faction: FactionId, kind: string): string | null => {
  const factor = repeatFactor(state, faction, kind);
  if (!isRepeatKind(kind) || factor === 1) return null;
  const { noun, quip } = REPEATED[kind];
  const price = factor === 1.5 ? 'half as dear again' : factor === 2 ? 'twice the price' : `${factor} times the price`;
  return `${ORDINALS[repeatsOf(state, faction, kind)] ?? 'Another'} ${noun} today: ${price}, ${quip}.`;
};

/** canPay for an order that may be a repetition. The refusal then says why the price is what it is. */
export const canRepeat = (state: GameState, faction: FactionId, kind: string, cost: ActionCost): Check => {
  const check = canPay(state, faction, cost);
  const note = check.ok || apOf(state, faction) < cost.ap ? null : repeatNote(state, faction, kind);
  return note ? { ok: false, reason: `${check.reason} ${note}` } : check;
};

/** What an order of this turn really cost, by its key. */
export const billOf = (state: GameState, key: string): ActionCost | undefined => state.paidThisTurn?.[key];

/** Zones beyond those a great power runs for free. */
export const zonesTooMany = (state: GameState, faction: FactionId): number =>
  (MAJOR_FACTIONS.includes(faction)
    ? Math.max(0, Object.values(state.zones).filter(z => z.controller === faction).length - RULES.realm.freeZones) : 0);

/** Economy that each zone beyond the free ones costs this power a turn. The level can make it dearer for the player. */
export const zoneUpkeep = (state: GameState, faction: FactionId): number => RULES.realm.upkeep * upkeepFactor(state, faction);

/** Economy a power pays each turn to run its zones. */
export const realmUpkeep = (state: GameState, faction: FactionId): number => zonesTooMany(state, faction) * zoneUpkeep(state, faction);

/** Null while the player may campaign in and attack this zone, otherwise the word that was given to a rival, whoever holds it now. See ultimatum.ts. */
export const promiseProblem = (state: GameState, actor: FactionId, zoneId: string): string | null => {
  const promise = actor !== state.playerFaction ? undefined
    : state.promises?.find(p => p.zoneId === zoneId && p.untilTurn >= state.turn);
  return promise ? `You promised ${state.factions[promise.to].shortName} to leave ${state.zones[zoneId].name} alone until turn ${promise.untilTurn} is over. It was a slow week, and they wrote it down.` : null;
};

export const isBlocked = (state: GameState, zoneId: string): boolean =>
  (state.blockedZones?.[zoneId] ?? 0) > 0;
