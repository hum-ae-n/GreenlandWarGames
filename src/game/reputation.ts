// Reputation: what the world thinks of the player's own orders, and what that changes.
// Three things follow from it, all here: the odds of treaties, the price of diplomatic orders and the tension of own orders.
import type { FactionId, GameState, PlayerReputation } from '../types/game';
import { signingShift } from './modifiers';
import { signalPoints } from './orbit';
import { alarmOf, treatyDistrust } from './signatures';
import { getTensionBetween } from './state';
import { techBonuses } from './technology';

export type DecisionType =
  | 'military_aggression'
  | 'military_defense'
  | 'treaty_signed'
  | 'treaty_broken'
  | 'humanitarian_action'
  | 'economic_sanction'
  | 'economic_cooperation'
  | 'environmental_protection'
  | 'environmental_exploitation'
  | 'indigenous_support'
  | 'indigenous_ignored'
  | 'diplomatic_success'
  | 'diplomatic_failure'
  | 'territorial_claim'
  | 'territorial_liberation'
  | 'crisis_escalation'
  | 'crisis_deescalation'
  | 'nuclear_threat';

export type Trait = 'militarism' | 'reliability' | 'diplomacy' | 'environmentalism' | 'humanRights' | 'economicFairness';

const TRAIT_WEIGHTS: Record<Trait, number> = {
  militarism: 0.1,
  reliability: 0.25,
  diplomacy: 0.2,
  environmentalism: 0.15,
  humanRights: 0.15,
  economicFairness: 0.15,
};

const TRAITS = Object.keys(TRAIT_WEIGHTS) as Trait[];

/** Weighted average of the traits. Militarism counts against you. */
export const overallReputation = (rep: Pick<PlayerReputation, Trait>): number =>
  Math.round(TRAITS.reduce((sum, trait) =>
    sum + (trait === 'militarism' ? 100 - rep.militarism : rep[trait]) * TRAIT_WEIGHTS[trait], 0));

/** Applies one kind of decision to a reputation. `scale` softens routine acts. */
export const applyDecision = (rep: PlayerReputation, type: DecisionType, scale = 1): void => {
  const effects = DECISION_TEMPLATES[type].effects;
  for (const trait of TRAITS)
    rep[trait] = Math.max(0, Math.min(100, rep[trait] + Math.round((effects[trait] ?? 0) * scale)));
  rep.overallReputation = overallReputation(rep);
};

// Decision templates - standard reputation effects for common actions
export const DECISION_TEMPLATES: Record<DecisionType, {
  description: string;
  effects: Partial<Record<Trait, number>>;
}> = {
  military_aggression: {
    description: 'Initiated military action',
    effects: { militarism: 15, reliability: -5, diplomacy: -10 },
  },
  military_defense: {
    description: 'Defended territory',
    effects: { militarism: 5, reliability: 5 },
  },
  treaty_signed: {
    description: 'Signed a treaty',
    effects: { reliability: 10, diplomacy: 10 },
  },
  treaty_broken: {
    description: 'Broke a treaty agreement',
    effects: { reliability: -25, diplomacy: -15 },
  },
  humanitarian_action: {
    description: 'Took humanitarian action',
    effects: { humanRights: 15, diplomacy: 5 },
  },
  economic_sanction: {
    description: 'Imposed economic sanctions',
    effects: { economicFairness: -10, diplomacy: -5, militarism: 5 },
  },
  economic_cooperation: {
    description: 'Engaged in economic cooperation',
    effects: { economicFairness: 10, diplomacy: 5 },
  },
  environmental_protection: {
    description: 'Protected environmental resources',
    effects: { environmentalism: 15, humanRights: 5 },
  },
  environmental_exploitation: {
    description: 'Exploited natural resources aggressively',
    effects: { environmentalism: -15, economicFairness: -5 },
  },
  indigenous_support: {
    description: 'Supported indigenous rights',
    effects: { humanRights: 15, diplomacy: 5 },
  },
  indigenous_ignored: {
    description: 'Ignored indigenous concerns',
    effects: { humanRights: -10, diplomacy: -5 },
  },
  diplomatic_success: {
    description: 'Achieved diplomatic success',
    effects: { diplomacy: 15, reliability: 5 },
  },
  diplomatic_failure: {
    description: 'Diplomatic effort failed',
    effects: { diplomacy: -5 },
  },
  territorial_claim: {
    description: 'Made territorial claim',
    effects: { militarism: 10, diplomacy: -5 },
  },
  territorial_liberation: {
    description: 'Liberated territory',
    effects: { humanRights: 10, diplomacy: 5 },
  },
  crisis_escalation: {
    description: 'Escalated a crisis',
    effects: { militarism: 20, reliability: -10, diplomacy: -15 },
  },
  crisis_deescalation: {
    description: 'De-escalated a crisis',
    effects: { militarism: -10, reliability: 10, diplomacy: 15 },
  },
  nuclear_threat: {
    description: 'Made nuclear threat',
    effects: { militarism: 30, reliability: -20, diplomacy: -25, humanRights: -15 },
  },
};

// --- What it changes ---

/** Where a match starts. A name like this changes no price and no tension. */
const NEUTRAL = { diplomacy: 60, militarism: 50 } as const;
/** The most a name can add to or take off a price, or the tension of an order, in percent. */
const NAME_LIMIT = 20;

const within = (value: number, limit: number): number => Math.max(-limit, Math.min(limit, value));

const reputationOf = (state: GameState, faction: FactionId): PlayerReputation | null =>
  faction === state.playerFaction ? state.playerReputation ?? null : null;

/** Points that the overall name and the diplomacy of the player add to the odds of a treaty. */
export const namePoints = (rep: Pick<PlayerReputation, 'overallReputation' | 'diplomacy'>): number =>
  Math.round((rep.overallReputation - 50) * 0.5 + (rep.diplomacy - 50) * 0.3);

/** Points off the odds of a treaty for each agreement broken, and once more for a name nobody trusts. */
export const BROKEN_WORD = { treaty: 15, deal: 5, unreliable: 30, unreliableBelow: 30 } as const;

/** % added to the influence price of a diplomatic order. Below zero for a good diplomat. Rivals pay the usual price. */
export const diplomacyPrice = (state: GameState, faction: FactionId): number => {
  const rep = reputationOf(state, faction);
  return rep ? within(Math.round((NEUTRAL.diplomacy - rep.diplomacy) / 2), NAME_LIMIT) : 0;
};

export interface TensionReason {
  label: string;
  /** % more tension, or less when below zero. */
  percent: number;
}

/** Why the orders of this power add more or less tension than usual. `military` is for operations, patrols and exercises. */
export const tensionReasons = (state: GameState, faction: FactionId, military: boolean): TensionReason[] => {
  const rep = reputationOf(state, faction);
  const warlike = rep ? within(Math.round((rep.militarism - NEUTRAL.militarism) / 2.5), NAME_LIMIT) : 0;
  const { calm } = techBonuses(state, faction);
  return [
    { label: `${state.factions[faction].shortName} alarms others`, percent: military ? alarmOf(faction) : 0 },
    { label: warlike > 0 ? 'Seen as warlike' : 'Seen as peaceful', percent: warlike },
    { label: 'Technology', percent: -calm },
  ].filter(reason => reason.percent !== 0);
};

/** How much more tension that is in all, in percent. */
export const tensionPremium = (state: GameState, faction: FactionId, military: boolean): number =>
  Math.round((tensionReasons(state, faction, military).reduce((all, { percent }) => all * (1 + percent / 100), 1) - 1) * 100);

/** The tension an order of this power really adds. An order that calms things down is left as it is. */
export const orderTension = (state: GameState, faction: FactionId, change: number, military = false): number =>
  change <= 0 ? change : Math.max(1, Math.round(change * (1 + tensionPremium(state, faction, military) / 100)));

// --- What the panel says ---

/** A name for the overall score. */
export const reputationTitle = (overall: number): string =>
  overall >= 80 ? 'Trusted by all' : overall >= 65 ? 'Respected power' : overall >= 50 ? 'Ordinary power'
    : overall >= 35 ? 'Doubtful power' : overall >= 20 ? 'Distrusted power' : 'Outcast';

export interface OddsPart {
  label: string;
  points: number;
}

/** Odds that a faction signs a treaty, from relations and standing. Pure: the roll happens in performPolicy. */
export const treatyOdds = (
  state: GameState,
  proposer: FactionId,
  target: FactionId
): { chance: number; reason: string; parts: OddsPart[] } => {
  const relation = getTensionBetween(state, proposer, target);
  if (!relation) return { chance: 0, reason: 'There are no diplomatic relations.', parts: [] };
  const name = state.factions[target].shortName;
  const rep = reputationOf(state, proposer);

  const base = { cooperation: 80, competition: 50, confrontation: 25, crisis: 10, conflict: 5 }[relation.tensionLevel];
  const relations = base - (relation.tensionValue - 50) * 0.2 - Math.max(0, relation.treaties.length - 1) * 10;
  /** What moves the odds besides relations, for the screen where the player decides. */
  const parts: OddsPart[] = [
    rep
      ? { label: 'Your reputation', points: namePoints(rep) }
      : { label: 'Legitimacy', points: (state.factions[proposer].resources.legitimacy - 50) * 0.3 },
    { label: 'Broken agreements', points: rep ? -rep.treatiesBroken * BROKEN_WORD.treaty : 0 },
    { label: 'Your word counts for little', points: rep && rep.reliability < BROKEN_WORD.unreliableBelow ? -BROKEN_WORD.unreliable : 0 },
    { label: 'Technology', points: techBonuses(state, proposer).treaties },
    { label: 'They use your satellites', points: signalPoints(state, proposer, target) },
    { label: `Distrust of ${state.factions[proposer].shortName}`, points: treatyDistrust(proposer) },
    { label: 'Rules of this match', points: signingShift(state, proposer, 'treaty') },
  ].filter(part => part.points !== 0);
  const chance = parts.reduce((sum, part) => sum + part.points, relations);

  let reason = `${name} sees too little in it for now.`;
  if (rep && rep.treatiesBroken > 0) reason = `${name} remembers the agreements you broke.`;
  else if (rep && rep.reliability < 40) reason = `${name} doubts that you keep your word.`;
  else if (relation.tensionLevel === 'crisis' || relation.tensionLevel === 'conflict')
    reason = `Tension with ${name} is too high.`;
  else if (relation.tensionLevel === 'confrontation') reason = `${name} does not trust you yet. Lower tension first.`;
  else if (treatyDistrust(proposer) < 0) reason = `${name} is slow to trust ${state.factions[proposer].shortName}.`;

  return { chance: Math.round(Math.max(5, Math.min(95, chance))), reason, parts };
};
