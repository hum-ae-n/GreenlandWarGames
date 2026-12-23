// Reputation System - Track player decisions and their cascading effects
import type { FactionId, GameState, PlayerReputation } from '../types/game';
import { signingShift } from './modifiers';
import { getTensionBetween } from './state';

// Reputation categories - how the world perceives the player
export interface ReputationProfile {
  // Core reputation metrics (0-100)
  militarism: number;        // Are you aggressive or peaceful?
  reliability: number;       // Do you keep your word?
  diplomacy: number;         // Are you a good negotiator?
  environmentalism: number;  // Do you protect the Arctic?
  humanRights: number;       // Do you respect indigenous rights?
  economicFairness: number;  // Are your trade practices fair?

  // Derived reputation scores
  overallReputation: number; // Calculated from above

  // Historical records
  /** Kept so older callers compile. Nothing is recorded here: the match log is the history. */
  decisionsHistory: unknown[];
  treatiesBroken: number;
  treatiesHonored: number;
  warsDeclared: number;
  peaceTreatiesSigned: number;
  zonesConquered: number;
  zonesLiberated: number;
}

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

type Trait = 'militarism' | 'reliability' | 'diplomacy' | 'environmentalism' | 'humanRights' | 'economicFairness';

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

// Get reputation-based modifiers for faction interactions
export const getReputationModifiers = (reputation: ReputationProfile): {
  treatyAcceptanceBonus: number;  // % bonus to treaty acceptance
  tensionReduction: number;        // Reduction to tension increases
  economicBonus: number;           // Bonus to economic deals
  allianceChance: number;          // Bonus to forming alliances
  aggressionPenalty: number;       // How much others react to aggression
} => {
  const overall = reputation.overallReputation;
  const reliability = reputation.reliability;
  const diplomacy = reputation.diplomacy;

  return {
    // Good reputation = easier treaties
    treatyAcceptanceBonus: Math.round((overall - 50) * 0.5 + (diplomacy - 50) * 0.3),

    // Good reliability = less tension buildup
    tensionReduction: Math.round((reliability - 50) * 0.2),

    // Fair economics = better deals
    economicBonus: Math.round((reputation.economicFairness - 50) * 0.3),

    // High diplomacy = easier alliances
    allianceChance: Math.round((diplomacy - 50) * 0.4 + (reliability - 50) * 0.3),

    // High militarism = stronger reactions to your aggression
    aggressionPenalty: Math.round(reputation.militarism * 0.3),
  };
};

// Apply reputation effects to game state (called each turn)
export const applyReputationEffects = (state: GameState, reputation: ReputationProfile): void => {
  // Modifiers are available for future use in tension calculations
  void getReputationModifiers(reputation);
  const playerFaction = state.playerFaction;

  // Adjust relations based on reputation
  state.relations.forEach(relation => {
    if (!relation.factions.includes(playerFaction)) return;

    const otherFaction = relation.factions[0] === playerFaction ? relation.factions[1] : relation.factions[0];

    // Very bad reputation = automatic tension increase
    if (reputation.overallReputation < 30) {
      relation.tensionValue += 2;
    }

    // Very good reputation = slight tension decrease
    if (reputation.overallReputation > 70) {
      relation.tensionValue -= 1;
    }

    // High militarism makes rivals more hostile
    if (reputation.militarism > 70) {
      const isRival = ['russia', 'china'].includes(otherFaction) ||
                      (otherFaction === 'usa' && playerFaction !== 'usa');
      if (isRival) {
        relation.tensionValue += 3;
      }
    }

    // Low reliability makes treaty-holders nervous
    if (reputation.reliability < 40 && relation.treaties.length > 0) {
      relation.tensionValue += 2;
    }

    // Cap tension
    relation.tensionValue = Math.max(0, Math.min(100, relation.tensionValue));
  });
};

// Get a reputation assessment as text
export const getReputationAssessment = (reputation: ReputationProfile): {
  title: string;
  description: string;
  warnings: string[];
  opportunities: string[];
} => {
  const overall = reputation.overallReputation;
  const warnings: string[] = [];
  const opportunities: string[] = [];

  // Title based on overall reputation
  let title: string;
  if (overall >= 80) {
    title = 'Global Paragon';
  } else if (overall >= 65) {
    title = 'Respected Power';
  } else if (overall >= 50) {
    title = 'Regional Player';
  } else if (overall >= 35) {
    title = 'Controversial Actor';
  } else if (overall >= 20) {
    title = 'International Pariah';
  } else {
    title = 'Rogue State';
  }

  // Description
  let description: string;
  if (overall >= 70) {
    description = 'Your nation is seen as a force for stability and cooperation. Other nations seek your partnership.';
  } else if (overall >= 50) {
    description = 'Your nation maintains a balanced reputation. Some see you as a partner, others with caution.';
  } else if (overall >= 30) {
    description = 'Your nation\'s actions have raised concerns internationally. Trust is limited.';
  } else {
    description = 'Your nation is viewed with deep suspicion. Most powers distrust your intentions.';
  }

  // Warnings
  if (reputation.militarism > 70) {
    warnings.push('High militarism is making other nations nervous');
  }
  if (reputation.reliability < 40) {
    warnings.push('Low reliability is undermining your diplomatic efforts');
  }
  if (reputation.humanRights < 40) {
    warnings.push('Human rights concerns are damaging your legitimacy');
  }
  if (reputation.environmentalism < 30) {
    warnings.push('Environmental record is attracting criticism');
  }
  if (reputation.treatiesBroken >= 2) {
    warnings.push('Your history of broken treaties makes new agreements difficult');
  }

  // Opportunities
  if (reputation.diplomacy > 70) {
    opportunities.push('High diplomatic reputation opens doors for new treaties');
  }
  if (reputation.reliability > 70) {
    opportunities.push('Your reliability makes you a sought-after alliance partner');
  }
  if (reputation.environmentalism > 70) {
    opportunities.push('Environmental leadership provides legitimacy boost');
  }
  if (reputation.humanRights > 70) {
    opportunities.push('Strong human rights record enhances global standing');
  }
  if (reputation.warsDeclared === 0 && reputation.peaceTreatiesSigned > 0) {
    opportunities.push('Your peaceful approach opens paths to Nobel Peace victory');
  }

  return { title, description, warnings, opportunities };
};

/** Odds that a faction signs a treaty, from relations and standing. Pure: the roll happens in performPolicy. */
export const treatyOdds = (
  state: GameState,
  proposer: FactionId,
  target: FactionId
): { chance: number; reason: string } => {
  const relation = getTensionBetween(state, proposer, target);
  if (!relation) return { chance: 0, reason: 'There are no diplomatic relations.' };
  const name = state.factions[target].shortName;

  const base = { cooperation: 80, competition: 50, confrontation: 25, crisis: 10, conflict: 5 }[relation.tensionLevel];
  let chance = base - (relation.tensionValue - 50) * 0.2 - Math.max(0, relation.treaties.length - 1) * 10;
  let reason = `${name} sees too little in it for now.`;

  const rep = proposer === state.playerFaction ? state.playerReputation : null;
  if (rep) {
    chance += Math.round((rep.overallReputation - 50) * 0.5 + (rep.diplomacy - 50) * 0.3) - rep.treatiesBroken * 15;
    if (rep.reliability < 30) chance -= 30;
  } else {
    chance += (state.factions[proposer].resources.legitimacy - 50) * 0.3;
  }

  chance += signingShift(state, proposer, 'treaty');

  if (rep && rep.treatiesBroken > 0) reason = `${name} remembers the agreements you broke.`;
  else if (rep && rep.reliability < 40) reason = `${name} doubts that you keep your word.`;
  else if (relation.tensionLevel === 'crisis' || relation.tensionLevel === 'conflict')
    reason = `Tension with ${name} is too high.`;
  else if (relation.tensionLevel === 'confrontation') reason = `${name} does not trust you yet. Lower tension first.`;

  return { chance: Math.round(Math.max(5, Math.min(95, chance))), reason };
};

// Get reputation-based event modifications
export const getReputationEventModifier = (
  reputation: ReputationProfile,
  eventType: 'crisis' | 'discovery' | 'alliance_offer' | 'sanction'
): number => {
  switch (eventType) {
    case 'crisis':
      // High militarism = more likely to face crises
      return Math.round((reputation.militarism - 50) * 0.2);

    case 'discovery':
      // Good environmental record = more discoveries
      return Math.round((reputation.environmentalism - 50) * 0.15);

    case 'alliance_offer':
      // Good reputation = more alliance offers
      return Math.round((reputation.overallReputation - 50) * 0.3);

    case 'sanction':
      // Bad reputation = more likely to face sanctions
      return Math.round((50 - reputation.overallReputation) * 0.25);

    default:
      return 0;
  }
};
