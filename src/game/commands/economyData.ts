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
    description: 'American bases in Norway and joint exercises. The snow is supplied locally, at no extra charge',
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
    description: 'Norwegian gas to the EU. Norway calls it friendship, and also sends the invoice',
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
    description: 'One command and two flags, watching the sky. So far the sky has behaved',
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
    description: 'EU money for roads and cables in Greenland. The plaques were paid for first',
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
    description: 'Each side sends what it has too much of. The other calls it a strategic asset',
    defaultDuration: 8,
    baseCost: 25,
    legitimacyRequired: 40,
    tensionRequirement: 'competition',
  },
  shipping_rights: {
    name: 'Shipping Rights Agreement',
    description: 'Lanes and harbours, open both ways. The ice has not signed',
    defaultDuration: 12,
    baseCost: 35,
    legitimacyRequired: 50,
    tensionRequirement: 'competition',
  },
  technology_sharing: {
    name: 'Technology Cooperation Pact',
    description: 'Both sides share their know-how, except the parts that they know how to do',
    defaultDuration: 10,
    baseCost: 40,
    legitimacyRequired: 55,
    tensionRequirement: 'cooperation',
  },
  joint_development: {
    name: 'Joint Development Zone',
    description: 'One contested patch, two drills. It is contested jointly now',
    defaultDuration: -1,
    baseCost: 50,
    legitimacyRequired: 60,
    tensionRequirement: 'cooperation',
  },
  military_access: {
    name: 'Military Access Agreement',
    description: 'Their bases take your soldiers. Both sides promise to wipe their boots',
    defaultDuration: -1,
    baseCost: 60,
    legitimacyRequired: 65,
    tensionRequirement: 'cooperation',
  },
  energy_contract: {
    name: 'Long-term Energy Contract',
    description: 'Energy, guaranteed for years. The price is guaranteed to be discussed',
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

// --- Small print ---

interface DealWords { signed: readonly string[]; renewed: readonly string[]; ended: readonly string[] }

/** What the papers add to the numbers. */
export const DEAL_WORDS: Readonly<Record<TradeDealType, DealWords>> = {
  resource_exchange: {
    signed: [
      'Each side gives away what it has too much of and calls it generosity.',
      'The scales were provided by one side and are being weighed by the other.',
      'Oil goes one way, minerals the other, and the paperwork in circles.',
      'Schedule 2 defines a barrel. Schedule 3 defines a full one.',
    ],
    renewed: [
      'The scales have been weighed again. They have put on a little.',
      'Both sides complained about the price, so it must be right.',
      'Schedule 3 was tightened: a full barrel now has something in it.',
    ],
    ended: [
      'The last barrel arrived with a ribbon on it. The barrel was empty.',
      'Both sides are sure that they gave more. Both have a chart.',
      'The scales are in dispute, and weigh nothing until further notice.',
    ],
  },
  shipping_rights: {
    signed: [
      'Your ships may use their lanes. The lanes are where the ice is not.',
      'Right of way goes to the larger ship, or to the ship with the larger lawyer.',
      'The harbour master was consulted last, and has parked accordingly.',
      'Free passage costs a fee. The word "free" describes the mood.',
    ],
    renewed: [
      'The buoys have been repainted. They are still where the ice left them.',
      'Free passage has become cheaper, and slightly less free.',
      'The harbour master has seen the new text. He has parked across it.',
    ],
    ended: [
      'The lanes are closed. The ice had been saying so for months.',
      'Passage is no longer free. It turns out that it never was.',
      'The harbour master waved goodbye, using one of the official gestures.',
    ],
  },
  technology_sharing: {
    signed: [
      'Both sides will share everything they were going to publish anyway.',
      'The engineers got along at once. The ministries are looking into it.',
      'The joint icebreaker design has two bows, because neither side would take the stern.',
      'All files are shared. The password is with a committee.',
    ],
    renewed: [
      'The committee has found the password. It was "password".',
      'The engineers were not told that it had nearly ended. They had not told anyone that it had begun.',
      'The icebreaker with two bows will be kept. It is excellent at meetings.',
    ],
    ended: [
      'Each side takes home its own secrets and most of the other\'s.',
      'The engineers go on writing to each other, under the subject line "Recipes".',
      'The shared folder is read-only now, as it always was in practice.',
    ],
  },
  joint_development: {
    signed: [
      'Two flags, one hole in the ground. The ribbon was cut twice.',
      'The profits are shared equally. So is the definition of "equally".',
      'The zone is contested, so the car park has two entrances.',
      'Both sides will dig from their own end and hope for the best.',
    ],
    renewed: [
      'The hole is deeper and the friendship is about as deep as before.',
      'The two tunnels have met. They missed by nine metres, which is close for diplomacy.',
      'The second car park entrance has been declared a success.',
    ],
    ended: [
      'The hole stays. Custody of the hole is being discussed.',
      'Both flags have been taken in. The pole is claimed by a third party.',
      'The car park will be used as a car park, for the first time.',
    ],
  },
  military_access: {
    signed: [
      'Their gate is open to your soldiers, between nine and five.',
      'You may use the runway. The snow on it is a national matter.',
      'The guests bring their own flag and take their own rubbish home.',
      'The visitor badge must be worn over the camouflage.',
    ],
    renewed: [
      'The visitor badges have been reissued. One went to a seal, after a mix-up.',
      'The gate now opens at eight. This took a summit.',
      'The snow on the runway has been promoted to a joint matter.',
    ],
    ended: [
      'Please return the visitor badges. All of them. We counted.',
      'The gate is shut. Somebody has left a tank inside and would like a word.',
      'The runway is national again, snow included.',
    ],
  },
  energy_contract: {
    signed: [
      'The price formula has eleven variables, and one of them is the weather in Rotterdam.',
      'The tap is on one side of the border and the opinion about it is on the other.',
      'Delivery is guaranteed, except in the event of events.',
      'It was signed on top of a pipeline, because somebody wanted a warm seat.',
    ],
    renewed: [
      'A twelfth variable was added to the formula. It is hope.',
      'The guarantee was renewed. The event of events has been widened a little.',
      'The tap has been oiled, which counts as a joint project.',
    ],
    ended: [
      'The tap has been closed, slowly, for the cameras.',
      'The formula will be given to a university, as a warning.',
      'The pipeline remains. It hums the old tune.',
    ],
  },
};

/** What a government says when it closes a trade. */
export const SANCTION_WORDS: Readonly<Record<SanctionType, readonly string[]>> = {
  trade_embargo: [
    'Nothing may cross the border, apart from statements.',
    'The embargo is total. The list of exceptions comes in two volumes.',
    'All trade stops at midnight. The queue at the crossing starts at noon.',
  ],
  sector_sanctions: [
    'Three industries are hit. The other forty have hired the same lawyer to stay off the list.',
    'The list was drawn up overnight. It contains a bakery, which will be looked into.',
    'The measures are targeted. The target is described as "over there".',
  ],
  financial_sanctions: [
    'The accounts are frozen, which up here is mostly a formality.',
    'No bank may touch their money. Several banks have asked how to stop.',
    'The yacht of a minister has been seized. He is sure that it was a loan.',
  ],
  technology_ban: [
    'No more chips, sensors or software updates. Their fleet will stay on last year\'s version.',
    'Everything with a plug is now a strategic good. Kettles are under review.',
    'The ban covers advanced technology, and one very advanced toaster.',
  ],
  shipping_ban: [
    'Their ships must take the long way round. The long way is under ice.',
    'The harbours are closed to them. The gulls have applied for a waiver.',
    'Their captains may wave in passing. They may not pass.',
  ],
};

export const LIFTED_WORDS = [
  'Both sides call it a victory, using the same photograph.',
  'The customs officers have been told. They would like that in writing.',
  'The list goes back into the drawer. The drawer stays open.',
  'Trade resumes at once, or whenever the form is found.',
  'The sanction is lifted. The press release imposing it is still up, for the traffic.',
  'Each capital says the other one blinked. There is film of both blinking.',
] as const;
