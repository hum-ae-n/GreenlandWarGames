// One order and one weakness for each great power, with every number behind them.
// The title screen loads this file, so it may import nothing but types. The rule files ask it for their numbers.
import type { FactionId, GameState } from '../types/game';

export interface Signature {
  /** What it is to be this power, in at most 6 words. For the card on the new-game screen. */
  line: string;
  /** Id of the order in GAME_ACTIONS. */
  order: string;
  orderName: string;
  orderText: string;
  weaknessName: string;
  weaknessText: string;
  /** The problem of the first turns, in one sentence. */
  opening: string;
}

// --- Every number, once ---

export const SIGNATURE_NUMBERS = {
  /** Turns before the same order can be given again. */
  cooldown: 4,
  carrier: { cost: { eo: 30, ip: 10 }, turns: 2, reach: 1, readiness: 8 },
  convoy: { cost: { eo: 30, ip: 10 }, support: 15, garrison: 2 },
  loan: { cost: { eo: 90 }, influence: 35, support: 10 },
  standard: { cost: { eo: 30, ip: 12 }, turns: 3, cut: 15, legitimacy: 4 },
} as const;

export const WEAKNESS_NUMBERS = {
  /** USA: % more tension from its military orders. */
  alarm: 20,
  /** Russia: points off the odds that a treaty it proposes is signed. */
  distrust: 10,
  /** China: % more economy for each new unit. */
  unitPrice: 20,
} as const;

const N = SIGNATURE_NUMBERS;
const W = WEAKNESS_NUMBERS;

export const SIGNATURES: Partial<Record<FactionId, Signature>> = {
  usa: {
    line: 'Friends included. Friendship billed separately.',
    order: 'carrier_group',
    orderName: 'Carrier group',
    orderText: `Your ships and aircraft reach ${N.carrier.reach} zone further, this turn and next.`,
    weaknessName: 'Loud arrival',
    weaknessText: `Your military orders add ${W.alarm}% more tension.`,
    opening: 'You hold three zones, but Russia and China distrust you from day one.',
  },
  russia: {
    line: 'Seven zones, all officially delighted.',
    order: 'ice_convoy',
    orderName: 'Ice convoy',
    orderText: `Every campaign against you loses ${N.convoy.support} support, and zones in danger get troops.`,
    weaknessName: 'Bad name',
    weaknessText: `Your treaty offers are ${W.distrust} points less likely to be signed.`,
    opening: 'You hold seven zones, and others will campaign to win them from you.',
  },
  china: {
    line: 'Near-Arctic, if you squint from Beijing.',
    order: 'silk_loan',
    orderName: 'Silk loan',
    orderText: `Turns ${N.loan.cost.eo} economy into ${N.loan.influence} influence and more support for your campaigns.`,
    weaknessName: 'Far from home',
    weaknessText: `Your new units cost ${W.unitPrice}% more economy.`,
    opening: 'You hold no zone and have two ships. Claim ground beside them first.',
  },
  eu: {
    line: 'No zones, no army, excellent forms.',
    order: 'green_standard',
    orderName: 'Green standard',
    orderText: `The other great powers earn ${N.standard.cut}% less from zones for ${N.standard.turns} turns.`,
    weaknessName: 'Slow to agree',
    weaknessText: 'An invasion takes all action points of a full turn.',
    opening: 'You hold no zone and have no ground forces. Win ground by peaceful means.',
  },
};

// --- What a match remembers ---

export interface SignatureUse {
  /** The turn the order was given. */
  usedOn: number;
  /** The last turn it works on. */
  until: number;
}

declare module '../types/game' {
  interface GameState {
    /** The last use of each power's own order. Missing until the first one. */
    signatureUse?: Partial<Record<FactionId, SignatureUse>>;
  }
  interface MilitaryUnitState {
    /** Zones this unit reaches further than usual, while its power has a carrier group out. */
    extraReach?: number;
  }
}

export const signatureOf = (faction: FactionId): Signature | null => SIGNATURES[faction] ?? null;

/** The first turn on which this power may give its own order again. */
export const readyOn = (state: GameState, faction: FactionId): number => {
  const use = state.signatureUse?.[faction];
  return use ? use.usedOn + N.cooldown : 0;
};

/** The last turn on which this power's own order works, or null when it is not in force now. */
export const inForceUntil = (state: GameState, faction: FactionId): number | null => {
  const until = state.signatureUse?.[faction]?.until;
  return until !== undefined && until >= state.turn ? until : null;
};

/** Notes the use of an order that works for `turns` turns, this one included. */
export const noteSignature = (state: GameState, faction: FactionId, turns: number): void => {
  state.signatureUse = { ...state.signatureUse, [faction]: { usedOn: state.turn, until: state.turn + turns - 1 } };
};

/** Zones that ships and aircraft of this power reach further right now. */
export const extraReach = (state: GameState, faction: FactionId): number =>
  faction === 'usa' && inForceUntil(state, faction) !== null ? N.carrier.reach : 0;

const GREAT_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** What a power's income from zones is multiplied by while the green standard is in force. */
export const standardFactor = (state: GameState, faction: FactionId): number =>
  faction !== 'eu' && GREAT_POWERS.includes(faction) && inForceUntil(state, 'eu') !== null ? 1 - N.standard.cut / 100 : 1;

// --- Weaknesses ---

/** % more tension from this power's military orders. */
export const alarmOf = (faction: FactionId): number => (faction === 'usa' ? W.alarm : 0);

/** Points on the odds that a treaty this power proposes is signed. */
export const treatyDistrust = (faction: FactionId): number => (faction === 'russia' ? -W.distrust : 0);

/** What a new unit's price is multiplied by. */
export const unitPriceFactor = (faction: FactionId): number => (faction === 'china' ? 1 + W.unitPrice / 100 : 1);

/** True when an invasion takes every action point of a turn. */
export const invadesSlowly = (faction: FactionId): boolean => faction === 'eu';
