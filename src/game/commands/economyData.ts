import type { FactionId } from '../../types/game';
import type { Sanction, SanctionType, SupplyChainDependency, TradeDeal, TradeDealType } from '../economics';

/** Starting deals, supply chains and the price list for deals and sanctions. */

// Starting trade deals (summer 2027)
export const createStartingTradeDeals = (): TradeDeal[] => [
  {
    id: 'nato_defense_sharing',
    type: 'military_access',
    factions: ['usa', 'norway'],
    name: 'NATO Nordic Defense Agreement',
    description: 'US bases in Norway, joint Arctic exercises',
    turnsRemaining: -1,
    effects: {
      faction1Gains: { zoneAccess: ['barents_north', 'norwegian_sea'], militarySupport: 10 },
      faction2Gains: { militarySupport: 25, economicOutput: 5 },
    },
    isActive: true,
    signedOnTurn: 0,
  },
  {
    id: 'china_russia_energy',
    type: 'energy_contract',
    factions: ['russia', 'china'],
    name: 'Power of Siberia',
    description: 'Russian gas to China. The second pipe is nearly agreed, except for the price',
    turnsRemaining: -1,
    effects: {
      faction1Gains: { economicOutput: 15, influencePoints: 5 },
      faction2Gains: { economicOutput: 5, tensionReduction: 5 },
    },
    isActive: true,
    signedOnTurn: 0,
  },
  {
    id: 'eu_norway_energy',
    type: 'energy_contract',
    factions: ['norway', 'eu'],
    name: 'North Sea Gas Supply',
    description: 'Norwegian energy exports to EU',
    turnsRemaining: -1,
    effects: {
      faction1Gains: { economicOutput: 20, influencePoints: 3 },
      faction2Gains: { economicOutput: 5, tensionReduction: 3 },
    },
    isActive: true,
    signedOnTurn: 0,
  },
  {
    id: 'us_canada_norad',
    type: 'military_access',
    factions: ['usa', 'canada'],
    name: 'NORAD Arctic Defense',
    description: 'Joint air defense and monitoring',
    turnsRemaining: -1,
    effects: {
      faction1Gains: { zoneAccess: ['beaufort_ca', 'northwest_passage'], militarySupport: 15 },
      faction2Gains: { militarySupport: 30, influencePoints: 5 },
    },
    isActive: true,
    signedOnTurn: 0,
  },
  {
    id: 'us_greenland_defence',
    type: 'military_access',
    factions: ['usa', 'denmark'],
    name: 'New York Agreement 2026',
    description: 'US defence areas in Greenland. Who owns the island is on page one, for those who read it',
    turnsRemaining: -1,
    effects: {
      faction1Gains: { zoneAccess: ['greenland_north', 'greenland_south', 'greenland_east'], militarySupport: 10 },
      faction2Gains: { militarySupport: 20, influencePoints: 3 },
    },
    isActive: true,
    signedOnTurn: 0,
  },
  {
    id: 'denmark_greenland_dev',
    type: 'joint_development',
    factions: ['denmark', 'eu'],
    name: 'Greenland Development Fund',
    description: 'EU investment in Greenland infrastructure',
    turnsRemaining: -1,
    effects: {
      faction1Gains: { economicOutput: 10, influencePoints: 5 },
      faction2Gains: { zoneAccess: ['greenland_east', 'greenland_north'], economicOutput: 3 },
    },
    isActive: true,
    signedOnTurn: 0,
  },
];

// Starting supply chain dependencies
export const createStartingSupplyChains = (): SupplyChainDependency[] => [
  {
    type: 'energy_import',
    faction: 'eu',
    dependsOn: ['norway', 'usa'],
    vulnerabilityLevel: 65,
    disrupted: false,
    economicImpact: 25,
  },
  {
    type: 'energy_import',
    faction: 'china',
    dependsOn: ['russia'],
    vulnerabilityLevel: 40,
    disrupted: false,
    economicImpact: 15,
  },
  {
    type: 'rare_earth_minerals',
    faction: 'usa',
    dependsOn: ['china'],
    vulnerabilityLevel: 70,
    disrupted: false,
    economicImpact: 20,
  },
  {
    type: 'rare_earth_minerals',
    faction: 'eu',
    dependsOn: ['china'],
    vulnerabilityLevel: 75,
    disrupted: false,
    economicImpact: 25,
  },
  {
    type: 'shipping_services',
    faction: 'china',
    dependsOn: ['russia'],
    vulnerabilityLevel: 50,
    disrupted: false,
    economicImpact: 10,
  },
  {
    type: 'food_supplies',
    faction: 'russia',
    dependsOn: ['canada', 'usa'],
    vulnerabilityLevel: 30,
    disrupted: false,
    economicImpact: 10,
  },
  {
    type: 'military_equipment',
    faction: 'norway',
    dependsOn: ['usa', 'eu'],
    vulnerabilityLevel: 45,
    disrupted: false,
    economicImpact: 15,
  },
  {
    type: 'shipping_services',
    faction: 'eu',
    dependsOn: ['norway', 'denmark'],
    vulnerabilityLevel: 35,
    disrupted: false,
    economicImpact: 10,
  },
];

// Trade deal templates
export const TRADE_DEAL_TEMPLATES: Record<TradeDealType, {
  name: string;
  description: string;
  defaultDuration: number;
  baseCost: number;
  legitimacyRequired: number;
  tensionRequirement: 'cooperation' | 'competition' | 'any';
}> = {
  resource_exchange: {
    name: 'Resource Exchange Agreement',
    description: 'Mutual exchange of natural resources',
    defaultDuration: 8,
    baseCost: 25,
    legitimacyRequired: 40,
    tensionRequirement: 'competition',
  },
  shipping_rights: {
    name: 'Shipping Rights Agreement',
    description: 'Access to shipping lanes and ports',
    defaultDuration: 12,
    baseCost: 35,
    legitimacyRequired: 50,
    tensionRequirement: 'competition',
  },
  technology_sharing: {
    name: 'Technology Cooperation Pact',
    description: 'Sharing of Arctic technology and expertise',
    defaultDuration: 10,
    baseCost: 40,
    legitimacyRequired: 55,
    tensionRequirement: 'cooperation',
  },
  joint_development: {
    name: 'Joint Development Zone',
    description: 'Shared resource extraction in contested area',
    defaultDuration: -1,
    baseCost: 50,
    legitimacyRequired: 60,
    tensionRequirement: 'cooperation',
  },
  military_access: {
    name: 'Military Access Agreement',
    description: 'Base access and military cooperation',
    defaultDuration: -1,
    baseCost: 60,
    legitimacyRequired: 65,
    tensionRequirement: 'cooperation',
  },
  energy_contract: {
    name: 'Long-term Energy Contract',
    description: 'Guaranteed energy supply agreement',
    defaultDuration: 16,
    baseCost: 45,
    legitimacyRequired: 45,
    tensionRequirement: 'any',
  },
};

// Sanction templates
export const SANCTION_TEMPLATES: Record<SanctionType, {
  name: string;
  description: string;
  effects: Sanction['effects'];
  legitimacyCost: number;
  tensionIncrease: number;
}> = {
  trade_embargo: {
    name: 'Full Trade Embargo',
    description: 'Complete ban on trade with target',
    effects: {
      economicPenalty: 40,
      influencePenalty: 5,
      tradeBanned: [],
      techAccess: false,
      legitimacyEffect: -3,
    },
    legitimacyCost: 20,
    tensionIncrease: 35,
  },
  sector_sanctions: {
    name: 'Sector Sanctions',
    description: 'Targeted restrictions on key industries',
    effects: {
      economicPenalty: 20,
      influencePenalty: 3,
      tradeBanned: [],
      techAccess: true,
      legitimacyEffect: -1,
    },
    legitimacyCost: 10,
    tensionIncrease: 20,
  },
  financial_sanctions: {
    name: 'Financial Sanctions',
    description: 'Restrictions on banking and finance',
    effects: {
      economicPenalty: 30,
      influencePenalty: 4,
      tradeBanned: [],
      techAccess: true,
      legitimacyEffect: -2,
    },
    legitimacyCost: 15,
    tensionIncrease: 25,
  },
  technology_ban: {
    name: 'Technology Export Ban',
    description: 'Block high-tech and military exports',
    effects: {
      economicPenalty: 15,
      influencePenalty: 2,
      tradeBanned: [],
      techAccess: false,
      legitimacyEffect: 0,
    },
    legitimacyCost: 8,
    tensionIncrease: 15,
  },
  shipping_ban: {
    name: 'Shipping Lane Exclusion',
    description: 'Ban from international shipping routes',
    effects: {
      economicPenalty: 25,
      influencePenalty: 3,
      tradeBanned: [],
      techAccess: true,
      legitimacyEffect: -2,
    },
    legitimacyCost: 12,
    tensionIncrease: 30,
  },
};

// Calculate deal effects based on type and factions
export const calculateDealEffects = (
  type: TradeDealType,
  faction1: FactionId
): TradeDeal['effects'] => {
  // Base effects vary by deal type
  switch (type) {
    case 'resource_exchange':
      return {
        faction1Gains: { economicOutput: 8, tensionReduction: 2 },
        faction2Gains: { economicOutput: 8, tensionReduction: 2 },
      };
    case 'shipping_rights':
      return {
        faction1Gains: { economicOutput: 5, zoneAccess: [] }, // Populated based on partner's zones
        faction2Gains: { economicOutput: 10, influencePoints: 2 },
      };
    case 'technology_sharing':
      return {
        faction1Gains: { icebreakerAccess: true, economicOutput: 3 },
        faction2Gains: { icebreakerAccess: true, economicOutput: 3 },
      };
    case 'joint_development':
      return {
        faction1Gains: { economicOutput: 12, tensionReduction: 5 },
        faction2Gains: { economicOutput: 12, tensionReduction: 5 },
      };
    case 'military_access':
      return {
        faction1Gains: { militarySupport: 15, zoneAccess: [] },
        faction2Gains: { militarySupport: 10, influencePoints: 5 },
      };
    case 'energy_contract': {
      // Energy exporter vs importer
      const exporters: FactionId[] = ['russia', 'norway', 'canada', 'usa'];
      const isExporter = exporters.includes(faction1);
      return {
        faction1Gains: isExporter
          ? { economicOutput: 15, influencePoints: 3 }
          : { economicOutput: 5, tensionReduction: 3 },
        faction2Gains: isExporter
          ? { economicOutput: 5, tensionReduction: 3 }
          : { economicOutput: 15, influencePoints: 3 },
      };
    }
    default:
      return {
        faction1Gains: { economicOutput: 5 },
        faction2Gains: { economicOutput: 5 },
      };
  }
};
