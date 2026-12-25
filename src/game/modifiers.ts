// Rules that change a single match: the modifiers a player picks, and the ladder's rules, which add up rank by rank.
// The title screen loads this file, so it may import nothing but types. Rule files ask it for their numbers.
import type { FactionId, GameState, TensionLevel } from '../types/game';

/** One of the ids in MODIFIERS. */
export type ModifierId = string;

export interface ModifierInfo {
  id: ModifierId;
  /** Two or three words, e.g. "Early thaw". */
  name: string;
  /** One sentence with the numbers. It states everything the modifier does. */
  text: string;
  /** For the player: easier, harder, or only different. */
  feel: 'easier' | 'harder' | 'different';
  /** Cannot be combined with these. */
  clashes?: readonly ModifierId[];
}

export interface LadderRule {
  /** 1-8. A match at rank n is on Commander with rules 1 to n. */
  rank: number;
  name: string;
  text: string;
}

declare module '../types/game' {
  interface GameState {
    /** Missing in matches saved before round 4. Read it with modifiersOf. */
    modifiers?: ModifierId[];
    /** Set for a match on the challenge ladder. */
    ladderRank?: number;
    /** The UTC date of a daily operation, "2026-05-31". */
    daily?: string;
  }
}

export const MAX_MODIFIERS = 3;

// --- Every number, once ---

/** The sentences below are written from these, and the helpers below read them. Percentages are whole numbers. */
export const MODIFIER_NUMBERS = {
  thaw: { ice: 65, melt: 2, months: 2 },
  winter: { months: 2, moveAp: 2 },
  fragile: { perPair: 15, lowest: 40 },
  boom: { fuel: 50, rest: 25 },
  trade: { odds: 20 },
  slowCooling: 50,
  restless: { chance: 55 },
  rareCrises: { chance: 15, size: 50 },
  builders: { waves: [2, 6, 10] },
  stakes: { points: 50 },
  labs: { turns: 1 },
  storms: { zones: 3 },
  sun: { summer: 4, winter: 2 },
  mobilisation: { readiness: 90, discount: 30 },
  watchful: { times: 2 },
  /** Tension is counted as the player reads it, 0 to 100. The rules store three times that. */
  disputed: { times: 2, chance: 10, tension: 5 },
  waiver: { turns: 3 },
  season: { times: 2 },
} as const;

export const LADDER_NUMBERS = {
  contestStart: 6,
  upkeep: { free: 1, economy: 10, influence: 1 },
  treasury: { economy: 100, influence: 40, share: 0.5 },
  silence: { legitimacy: 3 },
  partners: { odds: 25 },
  front: { economy: 9, influence: 6 },
} as const;

/** What the rules say without a modifier. Only for the sentences; tests/modifiers compares them with RULES. */
export const USUAL = {
  ice: 75, melt: 1, moveAp: 1, crisisChance: 30, waves: [3, 7, 12], contestPoints: 25, actionPoints: 3, treatyPoints: 10,
} as const;

const M = MODIFIER_NUMBERS;
const L = LADDER_NUMBERS;

const list = (numbers: readonly number[]): string =>
  `${numbers.slice(0, -1).join(', ')} and ${numbers[numbers.length - 1]}`;

export const MODIFIERS: readonly ModifierInfo[] = [
  {
    id: 'early_thaw', name: 'Early thaw', feel: 'different', clashes: ['long_winter'],
    text: `The ice starts at ${M.thaw.ice}% instead of ${USUAL.ice}%, melts by ${M.thaw.melt} points instead of ${USUAL.melt} each summer turn, and every zone is frozen ${M.thaw.months} months less, which opens more of them to claims.`,
  },
  {
    id: 'long_winter', name: 'Long winter', feel: 'different', clashes: ['early_thaw'],
    text: `The ice does not melt by itself in summer, every zone is frozen ${M.winter.months} months longer, and moving units in winter costs ${M.winter.moveAp} action points instead of ${USUAL.moveAp}.`,
  },
  {
    id: 'fragile_markets', name: 'Fragile markets', feel: 'harder',
    text: `Every pair of great powers in crisis or open conflict takes ${M.fragile.perPair}% off all market prices, down to ${M.fragile.lowest}% of the usual price.`,
  },
  {
    id: 'oil_boom', name: 'Oil boom', feel: 'different',
    text: `Oil and gas sell for ${M.boom.fuel}% more, and minerals and shipping for ${M.boom.rest}% less.`,
  },
  {
    id: 'open_skies', name: 'Open skies', feel: 'different',
    text: 'Satellites show every power all forces on the map, and nobody may use intelligence orders or influence campaigns.',
  },
  {
    id: 'free_trade', name: 'Free trade', feel: 'easier',
    text: `Your trade deals are ${M.trade.odds} points likelier to be signed, and nobody may impose sanctions.`,
  },
  {
    id: 'long_memories', name: 'Long memories', feel: 'harder', clashes: ['cool_heads'],
    text: `Tense relations calm down ${M.slowCooling}% more slowly by themselves.`,
  },
  {
    id: 'cool_heads', name: 'Cool heads', feel: 'easier', clashes: ['long_memories'],
    text: 'Tense relations calm down by themselves 2 times as fast.',
  },
  {
    id: 'restless_world', name: 'Restless world', feel: 'harder', clashes: ['rare_crises'],
    text: `While you have no crisis, a new one breaks out in ${M.restless.chance}% of turns instead of ${USUAL.crisisChance}%.`,
  },
  {
    id: 'rare_crises', name: 'Quiet but grim', feel: 'harder', clashes: ['restless_world'],
    text: `A crisis breaks out in only ${M.rareCrises.chance}% of turns instead of ${USUAL.crisisChance}%, but takes ${M.rareCrises.size}% more from you.`,
  },
  {
    id: 'builders_age', name: 'Age of builders', feel: 'different',
    text: `Grand projects open on turns ${list(M.builders.waves)} instead of ${list(USUAL.waves)}.`,
  },
  {
    id: 'high_stakes', name: 'High stakes', feel: 'different',
    text: `A contested zone is worth ${M.stakes.points} points instead of ${USUAL.contestPoints}, and the next one always opens as soon as one is settled.`,
  },
  {
    id: 'open_labs', name: 'Open laboratories', feel: 'easier',
    text: `Your research projects take ${M.labs.turns} turn less, except those of the last tier.`,
  },
  {
    id: 'storm_season', name: 'Storm season', feel: 'different',
    text: `Every turn a new storm closes ${M.storms.zones} zones for 1 turn: no claims, moves or operations there.`,
  },
  {
    id: 'midnight_sun', name: 'Midnight sun', feel: 'different',
    text: `Every power has ${M.sun.summer} action points in summer and ${M.sun.winter} in winter, instead of always ${USUAL.actionPoints}.`,
  },
  {
    id: 'mobilisation', name: 'Mobilisation', feel: 'different',
    text: `Every power starts at ${M.mobilisation.readiness} readiness or more, and new units cost ${M.mobilisation.discount}% less economy.`,
  },
  {
    id: 'watchful_public', name: 'Watchful public', feel: 'different',
    text: `Every military operation costs ${M.watchful.times} times its usual legitimacy.`,
  },
  {
    id: 'signed_disputed', name: 'Signed and disputed', feel: 'different',
    text: `Treaties signed during the match are worth ${M.disputed.times * USUAL.treatyPoints} points each instead of ${USUAL.treatyPoints}, but each turn every pair that has one runs a ${M.disputed.chance}% risk of reading it differently, for ${M.disputed.tension} more tension.`,
  },
  {
    id: 'waiver_season', name: 'Waiver season', feel: 'different', clashes: ['free_trade'],
    text: `Sanctions cost whoever imposes them no legitimacy, and every one of them runs out after ${M.waiver.turns} turns.`,
  },
  {
    id: 'forty_days', name: 'Forty days', feel: 'different',
    text: `Shipping income and tolls count ${M.season.times} times in summer and nothing at all in winter.`,
  },
];

export const LADDER: readonly LadderRule[] = [
  { rank: 1, name: 'No time to think', text: 'You cannot put a crisis off. Each one must be answered on the turn it arrives.' },
  { rank: 2, name: 'Sunk costs', text: 'When a rival finishes a grand project before you, you get none of your money back.' },
  { rank: 3, name: 'Wary partners', text: `While you are first on points, treaties and trade deals are ${L.partners.odds} points less likely to be signed.` },
  { rank: 4, name: 'Upkeep', text: `Your first unit is free. Each other unit costs you ${L.upkeep.economy} economy and ${L.upkeep.influence} influence a turn.` },
  { rank: 5, name: 'Late to the scene', text: `In every contested zone each rival great power begins with ${L.contestStart} points.` },
  { rank: 6, name: 'Leaking treasury', text: `At the end of each turn you lose half of your economy above ${L.treasury.economy} and half of your influence above ${L.treasury.influence}, before income arrives.` },
  { rank: 7, name: 'Impatient public', text: `You lose ${L.silence.legitimacy} legitimacy at the end of every turn without talks, a treaty proposal, a council motion or a protest.` },
  { rank: 8, name: 'Common front', text: `While you are first on points, each rival great power gets ${L.front.economy} extra economy and ${L.front.influence} extra influence a turn.` },
];

// --- Reading a match ---

/** The modifiers of a match that this version knows. */
export const modifiersOf = (state: GameState): ModifierInfo[] =>
  MODIFIERS.filter(m => state.modifiers?.includes(m.id));

export const hasModifier = (state: GameState, id: ModifierId): boolean => state.modifiers?.includes(id) ?? false;

/** True when the match is on the ladder at this rank or above. */
export const hasLadderRule = (state: GameState, rank: number): boolean => (state.ladderRank ?? 0) >= rank;

/** The ladder rules in force, lowest rank first. Empty off the ladder. */
export const ladderRulesOf = (state: GameState): LadderRule[] => LADDER.filter(rule => hasLadderRule(state, rule.rank));

const clash = (a: ModifierId, b: ModifierId): boolean => {
  const names = (id: ModifierId, other: ModifierId): boolean => !!MODIFIERS.find(m => m.id === id)?.clashes?.includes(other);
  return names(a, b) || names(b, a);
};

/** Can these be played together: known, all different, no clash, at most MAX_MODIFIERS. */
export const canCombine = (ids: readonly ModifierId[]): boolean =>
  ids.length <= MAX_MODIFIERS && new Set(ids).size === ids.length
  && ids.every((id, i) => MODIFIERS.some(m => m.id === id) && !ids.slice(0, i).some(other => clash(id, other)));

const GREAT_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** First on points and alone there. */
const playerLeads = (state: GameState): boolean => {
  const points = (f: FactionId): number => state.factions[f].victoryPoints;
  return GREAT_POWERS.every(f => f === state.playerFaction || points(f) < points(state.playerFaction));
};

// --- The start ---

/**
 * Stores the choice and changes the opening position. Called once, by createSession, right after applyDifficulty.
 * What cannot be played together is left out, the first named wins.
 */
export const applyModifiers = (state: GameState, ids: readonly ModifierId[], ladderRank?: number): void => {
  const chosen = ids.reduce<ModifierId[]>((kept, id) => (canCombine([...kept, id]) ? [...kept, id] : kept), []);
  if (chosen.length > 0) state.modifiers = chosen;
  if (ladderRank && ladderRank >= 1) state.ladderRank = Math.min(LADDER.length, Math.floor(ladderRank));

  const zones = Object.values(state.zones);
  if (hasModifier(state, 'early_thaw')) {
    state.globalIceExtent = Math.min(state.globalIceExtent, M.thaw.ice);
    zones.forEach(z => { z.iceMonths = Math.max(0, z.iceMonths - M.thaw.months); });
  }
  if (hasModifier(state, 'long_winter'))
    zones.forEach(z => { z.iceMonths = Math.min(12, z.iceMonths + M.winter.months); });
  if (hasModifier(state, 'mobilisation'))
    Object.values(state.factions).forEach(({ resources }) => {
      resources.militaryReadiness = Math.max(resources.militaryReadiness, M.mobilisation.readiness);
    });
};

/** What ladder rules pay out turn by turn. Called by resolveTurn right after runWorldEvents, before the rivals act. */
export const stepModifiers = (state: GameState): void => {
  if (!hasLadderRule(state, 8) || !playerLeads(state)) return;
  GREAT_POWERS.filter(f => f !== state.playerFaction).forEach(f => {
    const { resources } = state.factions[f];
    resources.economicOutput += L.front.economy;
    resources.influencePoints += L.front.influence;
  });
};

const COVERT: readonly string[] = ['intel', 'intelligence_gathering', 'influence_campaign'];

/** Why a power may not give an order in this match, for the player, or null when no rule forbids it. */
export const banned = (state: GameState, actor: FactionId, actionId: string): string | null => {
  const who = actor === state.playerFaction ? 'you' : state.factions[actor].shortName;
  if (hasModifier(state, 'open_skies') && COVERT.includes(actionId))
    return `Open skies: ${who === 'you' ? 'neither you nor anyone else' : `${who}, like everyone,`} may use intelligence or influence campaigns in this match.`;
  if (hasModifier(state, 'free_trade') && actionId === 'sanction') return 'Free trade: nobody may impose sanctions in this match.';
  return null;
};

// --- Numbers for the rule files. Each takes the usual number and returns it unchanged without a modifier. ---

/** Points of ice lost by itself in a summer turn. */
export const meltPerSummer = (state: GameState, usual: number): number =>
  hasModifier(state, 'early_thaw') ? M.thaw.melt : hasModifier(state, 'long_winter') ? 0 : usual;

/** Action points to move a group of units. */
export const movePrice = (state: GameState, usual: number): number =>
  hasModifier(state, 'long_winter') && state.season === 'winter' ? M.winter.moveAp : usual;

/** Action points a power starts this turn with, before projects and prizes. */
export const actionsPerTurn = (state: GameState, usual: number): number =>
  hasModifier(state, 'midnight_sun') ? M.sun[state.season] : usual;

const TENSE: readonly TensionLevel[] = ['crisis', 'conflict'];

/** What the usual market prices are multiplied by. */
export const priceFactors = (state: GameState): { fuel: number; rest: number } => {
  let fuel = 1;
  let rest = 1;
  if (hasModifier(state, 'oil_boom')) {
    fuel *= 1 + M.boom.fuel / 100;
    rest *= 1 - M.boom.rest / 100;
  }
  if (hasModifier(state, 'fragile_markets')) {
    const pairs = state.relations.filter(r =>
      TENSE.includes(r.tensionLevel) && r.factions.every(f => GREAT_POWERS.includes(f))).length;
    const left = Math.max(M.fragile.lowest, 100 - pairs * M.fragile.perPair) / 100;
    fuel *= left;
    rest *= left;
  }
  return { fuel, rest };
};

/** Points added to the odds that a treaty or trade deal of this power is signed. */
export const signingShift = (state: GameState, actor: FactionId, what: 'treaty' | 'deal'): number => {
  if (actor !== state.playerFaction) return 0;
  return (what === 'deal' && hasModifier(state, 'free_trade') ? M.trade.odds : 0)
    - (hasLadderRule(state, 3) && playerLeads(state) ? L.partners.odds : 0);
};

/** How much tense relations calm down by themselves in a turn. */
export const coolingOf = (state: GameState, usual: number): number =>
  hasModifier(state, 'long_memories') ? usual * (1 - M.slowCooling / 100) : hasModifier(state, 'cool_heads') ? usual * 2 : usual;

/** Chance of a crisis in a turn, in percent. */
export const crisisOdds = (state: GameState, usual: number): number =>
  hasModifier(state, 'restless_world') ? M.restless.chance : hasModifier(state, 'rare_crises') ? M.rareCrises.chance : usual;

/** Multiplies what a crisis takes from the player, on top of the difficulty. */
export const crisisSize = (state: GameState): number =>
  hasModifier(state, 'rare_crises') ? 1 + M.rareCrises.size / 100 : 1;

/** False on the ladder: a crisis there has to be answered at once. */
export const crisesCanWait = (state: GameState): boolean => !hasLadderRule(state, 1);

/** The turns on which grand projects open. */
export const projectWaves = (state: GameState, usual: readonly number[]): readonly number[] =>
  hasModifier(state, 'builders_age') ? M.builders.waves : usual;

/** Share of the money that comes back to a power that loses the race for a grand project. */
export const refundShareOf = (state: GameState, faction: FactionId, usual: number): number =>
  faction === state.playerFaction && hasLadderRule(state, 2) ? 0 : usual;

/** Victory points for winning a contested zone. */
export const contestPoints = (state: GameState, usual: number): number =>
  hasModifier(state, 'high_stakes') ? M.stakes.points : usual;

/** Chance that a new contested zone opens while there is none, in percent. */
export const contestOdds = (state: GameState, usual: number): number =>
  hasModifier(state, 'high_stakes') ? 100 : usual;

/** What a power has in a contested zone on the day it opens. */
export const contestStart = (state: GameState, faction: FactionId): number =>
  faction !== state.playerFaction && hasLadderRule(state, 5) ? L.contestStart : 0;

/** Turns that a research project takes. The last tier is the way to the scientific victory, so it keeps its time. */
export const researchTime = (state: GameState, usual: number, lastTier: boolean): number =>
  hasModifier(state, 'open_labs') && !lastTier ? Math.max(1, usual - M.labs.turns) : usual;

/** Zones that a new storm closes each turn. */
export const stormSize = (state: GameState): number => (hasModifier(state, 'storm_season') ? M.storms.zones : 0);

/** Economy that a new unit costs. */
export const unitPrice = (state: GameState, usual: number): number =>
  hasModifier(state, 'mobilisation') ? Math.ceil((usual * (100 - M.mobilisation.discount)) / 100) : usual;

/** Legitimacy that a military operation costs. */
export const operationPrice = (state: GameState, usual: number): number =>
  hasModifier(state, 'watchful_public') ? usual * M.watchful.times : usual;

/** True when every power can see everything. */
export const seesAll = (state: GameState): boolean => hasModifier(state, 'open_skies');

/** What the player pays for units each turn. */
export const upkeepOf = (state: GameState): { economy: number; influence: number } => {
  if (!hasLadderRule(state, 4)) return { economy: 0, influence: 0 };
  const units = state.militaryUnits.filter(u => u.owner === state.playerFaction && u.status !== 'destroyed').length;
  const paid = Math.max(0, units - L.upkeep.free);
  return { economy: paid * L.upkeep.economy, influence: paid * L.upkeep.influence };
};

/** What the player loses for hoarding, from what is in store before income. */
export const leakOf = (state: GameState): { economy: number; influence: number } => {
  if (!hasLadderRule(state, 6)) return { economy: 0, influence: 0 };
  const { economicOutput, influencePoints } = state.factions[state.playerFaction].resources;
  return {
    economy: Math.max(0, economicOutput - L.treasury.economy) * L.treasury.share,
    influence: Math.max(0, influencePoints - L.treasury.influence) * L.treasury.share,
  };
};

const DIPLOMACY: readonly string[] = ['propose_treaty', 'arctic_council_motion', 'diplomatic_protest', 'negotiate'];

/** Legitimacy the player loses this turn for not talking to anyone. `orders` are the ids of this turn's orders. */
export const silencePrice = (state: GameState, orders: readonly string[]): number =>
  hasLadderRule(state, 7) && !orders.some(id => DIPLOMACY.includes(id)) ? L.silence.legitimacy : 0;

/** Victory points for one treaty signed during the match. */
export const treatyWorth = (state: GameState, usual: number): number =>
  hasModifier(state, 'signed_disputed') ? usual * M.disputed.times : usual;

/** Chance a turn that two powers with a treaty between them read it differently, in percent. 0 without the modifier. */
export const disputeOdds = (state: GameState): number => (hasModifier(state, 'signed_disputed') ? M.disputed.chance : 0);

/** Legitimacy that a sanction costs whoever imposes it, on the day and in every turn it runs. */
export const sanctionShame = (state: GameState, usual: number): number => (hasModifier(state, 'waiver_season') ? 0 : usual);

/** The last turn a sanction imposed now is in force. `usual` is the date it would have anyway, undefined for none. */
export const sanctionEnds = (state: GameState, usual?: number): number | undefined => {
  if (!hasModifier(state, 'waiver_season')) return usual;
  const waived = state.turn + M.waiver.turns - 1;
  return usual === undefined ? waived : Math.min(usual, waived);
};

/** What the season makes of shipping income and tolls: 1 without the modifier. */
export const seasonOfShipping = (state: GameState): number =>
  !hasModifier(state, 'forty_days') ? 1 : state.season === 'summer' ? M.season.times : 0;
