// The technology tree. Only the player researches. Every effect listed here is read by a rule, and
// tests/rules/technology.test.ts proves it for each one.
import type { FactionId, GameState } from '../types/game';
import { researchTime } from './modifiers';

/** What a technology can do. Each key is read in exactly the place its comment names. */
export interface TechEffects {
  /** % more power in every battle you start (operations.ts). */
  attack?: number;
  /** % more power when you are attacked (operations.ts). */
  defence?: number;
  /** Garrisons of your zones grow back by themselves this much further (operations.ts). */
  garrison?: number;
  /** % closer the shown odds are to the truth against forces you cannot see (operations.ts). */
  intelligence?: number;
  /** Readiness each turn. */
  readiness?: number;
  /** % off the economy price of new units (operations.ts). */
  unitDiscount?: number;
  /** Economy each turn. */
  economy?: number;
  /** % more from the oil, gas and minerals of your zones (economics.ts, forecast.ts). */
  extraction?: number;
  /** % more from the shipping of your zones (economics.ts, forecast.ts). */
  shipping?: number;
  /** % less lost to broken supply chains (economics.ts). */
  resilience?: number;
  /** Icebreakers, once, on completion. Each adds 2% to extraction orders and tolls. */
  icebreakers?: number;
  /** Influence each turn. */
  influence?: number;
  /** Legitimacy each turn. */
  legitimacy?: number;
  /** Points on the odds of treaties (reputation.ts) and trade deals (deals.ts). */
  treaties?: number;
  /** % less tension from your policies and military operations (reputation.ts). */
  calm?: number;
}

export type TechBonuses = Required<TechEffects>;

declare module '../types/game' {
  interface GameState {
    /**
     * Finished technologies of the player, copied from the session so that battles, odds and prices can read them.
     * Missing in older matches: the next end of turn fills it in.
     */
    techs?: string[];
  }
}

// Technology categories
export type TechCategory = 'military' | 'economic' | 'diplomatic' | 'infrastructure';

// Technology tiers
export type TechTier = 1 | 2 | 3;

// Individual technology definition
export interface Technology {
  id: string;
  name: string;
  description: string;
  category: TechCategory;
  tier: TechTier;
  cost: {
    influencePoints: number;
    economicOutput: number;
    turnsToResearch: number;
  };
  prerequisites: string[];  // Tech IDs that must be researched first
  effects: TechEffects;
  flavor: string;  // Flavor text for immersion
}

// Player's technology state
export interface TechState {
  researched: string[];           // IDs of completed techs
  currentResearch: string | null; // Tech currently being researched
  researchProgress: number;       // Turns spent on current research
  techPoints: number;             // Accumulated research points
}

// Full technology tree
export const TECH_TREE: Record<string, Technology> = {
  // === TIER 1 - Foundational Technologies ===

  // Military Tier 1
  arctic_warfare_doctrine: {
    id: 'arctic_warfare_doctrine',
    name: 'Arctic Warfare Doctrine',
    description: 'Specialized military tactics for Arctic operations',
    category: 'military',
    tier: 1,
    cost: { influencePoints: 20, economicOutput: 30, turnsToResearch: 2 },
    prerequisites: [],
    effects: { attack: 5, readiness: 1 },
    flavor: 'Cold weather training and polar combat protocols for all branches.',
  },

  naval_modernization: {
    id: 'naval_modernization',
    name: 'Naval Modernization',
    description: 'Upgrade naval forces for Arctic operations',
    category: 'military',
    tier: 1,
    cost: { influencePoints: 25, economicOutput: 40, turnsToResearch: 2 },
    prerequisites: [],
    effects: { attack: 3, icebreakers: 2 },
    flavor: 'New hull designs and propulsion systems for ice-capable vessels.',
  },

  // Economic Tier 1
  offshore_drilling: {
    id: 'offshore_drilling',
    name: 'Offshore Drilling Tech',
    description: 'Improved oil and gas extraction in harsh conditions',
    category: 'economic',
    tier: 1,
    cost: { influencePoints: 15, economicOutput: 35, turnsToResearch: 2 },
    prerequisites: [],
    effects: { extraction: 10, economy: 4 },
    flavor: 'Floating platforms and subsea systems designed for Arctic conditions.',
  },

  arctic_shipping_routes: {
    id: 'arctic_shipping_routes',
    name: 'Arctic Shipping Expertise',
    description: 'Efficient use of Northern Sea Route and Northwest Passage',
    category: 'economic',
    tier: 1,
    cost: { influencePoints: 20, economicOutput: 25, turnsToResearch: 2 },
    prerequisites: [],
    effects: { shipping: 20, economy: 3, icebreakers: 1 },
    flavor: 'Navigation charts, ice forecasting, and convoy management systems.',
  },

  // Diplomatic Tier 1
  arctic_council_influence: {
    id: 'arctic_council_influence',
    name: 'Arctic Council Influence',
    description: 'Build institutional influence in Arctic governance',
    category: 'diplomatic',
    tier: 1,
    cost: { influencePoints: 30, economicOutput: 15, turnsToResearch: 2 },
    prerequisites: [],
    effects: { influence: 3, legitimacy: 1, treaties: 4 },
    flavor: 'Diplomatic corps specialized in Arctic multilateral institutions.',
  },

  indigenous_partnerships: {
    id: 'indigenous_partnerships',
    name: 'Indigenous Partnerships',
    description: 'Build relationships with Arctic indigenous peoples',
    category: 'diplomatic',
    tier: 1,
    cost: { influencePoints: 25, economicOutput: 20, turnsToResearch: 2 },
    prerequisites: [],
    effects: { legitimacy: 2, calm: 8 },
    flavor: 'Respect traditional knowledge and land rights for mutual benefit.',
  },

  // Infrastructure Tier 1
  polar_research_stations: {
    id: 'polar_research_stations',
    name: 'Open Research Stations',
    description: 'Real scientists, real instruments, and the door is not locked',
    category: 'infrastructure',
    tier: 1,
    cost: { influencePoints: 20, economicOutput: 30, turnsToResearch: 2 },
    prerequisites: [],
    effects: { legitimacy: 2, influence: 2 },
    flavor: 'Everybody may read the data. So far, that has kept the generals away.',
  },

  listening_stations: {
    id: 'listening_stations',
    name: 'Weather Stations with Ears',
    description: 'Officially they measure the wind. They face the neighbours',
    category: 'infrastructure',
    tier: 1,
    cost: { influencePoints: 20, economicOutput: 30, turnsToResearch: 2 },
    prerequisites: [],
    effects: { intelligence: 15, defence: 5, readiness: 2 },
    flavor: 'Eleven antennas, one thermometer. The thermometer is for visitors.',
  },

  arctic_ports: {
    id: 'arctic_ports',
    name: 'Arctic Port Development',
    description: 'Deep-water ports for Arctic shipping',
    category: 'infrastructure',
    tier: 1,
    cost: { influencePoints: 15, economicOutput: 45, turnsToResearch: 3 },
    prerequisites: [],
    effects: { economy: 6, resilience: 15 },
    flavor: 'Year-round operational ports with ice-resistant infrastructure.',
  },

  // === TIER 2 - Advanced Technologies ===

  // Military Tier 2
  submarine_fleet: {
    id: 'submarine_fleet',
    name: 'Advanced Submarine Fleet',
    description: 'Next-generation nuclear submarines for Arctic patrol',
    category: 'military',
    tier: 2,
    cost: { influencePoints: 40, economicOutput: 60, turnsToResearch: 3 },
    prerequisites: ['naval_modernization'],
    effects: { attack: 5, intelligence: 15 },
    flavor: 'Silent running under the ice cap with extended deployment capability.',
  },

  missile_defense: {
    id: 'missile_defense',
    name: 'Arctic Missile Defense',
    description: 'Integrated air and missile defense for Arctic airspace',
    category: 'military',
    tier: 2,
    cost: { influencePoints: 35, economicOutput: 55, turnsToResearch: 3 },
    prerequisites: ['arctic_warfare_doctrine'],
    effects: { defence: 12, readiness: 2 },
    flavor: 'Early warning radars and interceptor systems guarding polar approaches.',
  },

  special_operations: {
    id: 'special_operations',
    name: 'Arctic Special Operations',
    description: 'Elite scouts and raiders for the ice',
    category: 'military',
    tier: 2,
    cost: { influencePoints: 30, economicOutput: 40, turnsToResearch: 2 },
    prerequisites: ['arctic_warfare_doctrine'],
    effects: { attack: 4, intelligence: 15 },
    flavor: 'Ski troops, cold weather SEALS, and Arctic recon specialists.',
  },

  // Economic Tier 2
  deep_sea_mining: {
    id: 'deep_sea_mining',
    name: 'Deep Sea Mining',
    description: 'Extract minerals from the Arctic seabed',
    category: 'economic',
    tier: 2,
    cost: { influencePoints: 25, economicOutput: 50, turnsToResearch: 3 },
    prerequisites: ['offshore_drilling'],
    effects: { extraction: 12, economy: 6 },
    flavor: 'Remotely operated vehicles harvesting nodules from the ocean floor.',
  },

  lng_infrastructure: {
    id: 'lng_infrastructure',
    name: 'LNG Export Terminals',
    description: 'Liquefied natural gas processing and export',
    category: 'economic',
    tier: 2,
    cost: { influencePoints: 20, economicOutput: 55, turnsToResearch: 3 },
    prerequisites: ['offshore_drilling', 'arctic_ports'],
    effects: { economy: 10, resilience: 20 },
    flavor: 'Turn Arctic gas reserves into exportable global commodity.',
  },

  nuclear_icebreakers: {
    id: 'nuclear_icebreakers',
    name: 'Icebreakers Built at Home',
    description: 'Your own yard, your own reactors, your own delay',
    category: 'economic',
    tier: 2,
    cost: { influencePoints: 35, economicOutput: 70, turnsToResearch: 4 },
    prerequisites: ['arctic_shipping_routes', 'naval_modernization'],
    effects: { icebreakers: 3, shipping: 25, economy: 4, legitimacy: 1 },
    flavor: 'Three ministers will launch it, two of them before it floats.',
  },

  friendly_icebreakers: {
    id: 'friendly_icebreakers',
    name: 'Icebreakers from a Friend',
    description: 'Good ships, soon and cheaply, from somebody who has done this before',
    category: 'economic',
    tier: 2,
    cost: { influencePoints: 25, economicOutput: 45, turnsToResearch: 2 },
    prerequisites: ['arctic_shipping_routes'],
    effects: { icebreakers: 2, shipping: 12, treaties: 4 },
    flavor: 'The manual is excellent and in another language. So is the off switch.',
  },

  // Diplomatic Tier 2
  intelligence_network: {
    id: 'intelligence_network',
    name: 'Arctic Intelligence Network',
    description: 'Comprehensive surveillance and intelligence gathering',
    category: 'diplomatic',
    tier: 2,
    cost: { influencePoints: 45, economicOutput: 35, turnsToResearch: 3 },
    prerequisites: ['arctic_council_influence'],
    effects: { intelligence: 25, influence: 3 },
    flavor: 'SIGINT, HUMINT, and OSINT networks tracking Arctic activities.',
  },

  diplomatic_corps: {
    id: 'diplomatic_corps',
    name: 'Elite Diplomatic Corps',
    description: 'Highly trained Arctic specialists for negotiations',
    category: 'diplomatic',
    tier: 2,
    cost: { influencePoints: 40, economicOutput: 25, turnsToResearch: 2 },
    prerequisites: ['arctic_council_influence', 'indigenous_partnerships'],
    effects: { treaties: 8, calm: 12, legitimacy: 1 },
    flavor: 'Expert negotiators who understand Arctic geopolitics.',
  },

  // Infrastructure Tier 2
  arctic_bases: {
    id: 'arctic_bases',
    name: 'Forward Operating Bases',
    description: 'Military bases in remote Arctic locations',
    category: 'infrastructure',
    tier: 2,
    cost: { influencePoints: 30, economicOutput: 60, turnsToResearch: 3 },
    prerequisites: ['polar_research_stations'],
    effects: { garrison: 4, defence: 10 },
    flavor: 'Permanent military presence projecting power into the High Arctic.',
  },

  satellite_network: {
    id: 'satellite_network',
    name: 'Arctic Satellite Network',
    description: 'Dedicated polar orbit communications and surveillance',
    category: 'infrastructure',
    tier: 2,
    cost: { influencePoints: 35, economicOutput: 50, turnsToResearch: 3 },
    prerequisites: ['polar_research_stations'],
    effects: { intelligence: 20, influence: 2 },
    flavor: 'Real-time coverage of the entire Arctic region.',
  },

  // === TIER 3 - Advanced Technologies ===

  // Military Tier 3
  hypersonic_missiles: {
    id: 'hypersonic_missiles',
    name: 'Hypersonic Weapons',
    description: 'Next-generation strike capability',
    category: 'military',
    tier: 3,
    cost: { influencePoints: 60, economicOutput: 80, turnsToResearch: 4 },
    prerequisites: ['missile_defense', 'submarine_fleet'],
    effects: { attack: 10, readiness: 2 },
    flavor: 'Unstoppable projectiles that change the Arctic strategic balance.',
  },

  autonomous_drones: {
    id: 'autonomous_drones',
    name: 'Autonomous Drone Swarms',
    description: 'Unmanned systems for Arctic operations',
    category: 'military',
    tier: 3,
    cost: { influencePoints: 50, economicOutput: 70, turnsToResearch: 4 },
    prerequisites: ['special_operations', 'satellite_network'],
    effects: { attack: 7, unitDiscount: 15, intelligence: 15 },
    flavor: 'Expendable, intelligent systems operating in hostile environments.',
  },

  // Economic Tier 3
  arctic_renewables: {
    id: 'arctic_renewables',
    name: 'Arctic Renewable Energy',
    description: 'Wind, tidal, and geothermal power in the Arctic',
    category: 'economic',
    tier: 3,
    cost: { influencePoints: 35, economicOutput: 65, turnsToResearch: 4 },
    prerequisites: ['deep_sea_mining', 'lng_infrastructure'],
    effects: { economy: 8, legitimacy: 3, resilience: 25 },
    flavor: 'Clean energy independence in the world\'s harshest environment.',
  },

  rare_earth_processing: {
    id: 'rare_earth_processing',
    name: 'Rare Earth Processing',
    description: 'Refine Arctic rare earth minerals domestically',
    category: 'economic',
    tier: 3,
    cost: { influencePoints: 40, economicOutput: 75, turnsToResearch: 4 },
    prerequisites: ['deep_sea_mining'],
    effects: { economy: 8, extraction: 15, resilience: 30 },
    flavor: 'Break dependence on foreign rare earth supply chains.',
  },

  // Diplomatic Tier 3
  arctic_treaty_system: {
    id: 'arctic_treaty_system',
    name: 'Arctic Treaty Framework',
    description: 'Lead creation of binding Arctic governance',
    category: 'diplomatic',
    tier: 3,
    cost: { influencePoints: 70, economicOutput: 40, turnsToResearch: 4 },
    prerequisites: ['diplomatic_corps', 'intelligence_network'],
    effects: { treaties: 12, influence: 4, calm: 15, legitimacy: 3 },
    flavor: 'Shape the rules of the Arctic game itself.',
  },

  soft_power_projection: {
    id: 'soft_power_projection',
    name: 'Arctic Soft Power',
    description: 'Cultural and media influence in the Arctic',
    category: 'diplomatic',
    tier: 3,
    cost: { influencePoints: 55, economicOutput: 45, turnsToResearch: 3 },
    prerequisites: ['diplomatic_corps'],
    effects: { influence: 6, legitimacy: 3, calm: 10 },
    flavor: 'Win hearts and minds in the contest for Arctic narrative.',
  },

  // Infrastructure Tier 3
  ice_resistant_megastructures: {
    id: 'ice_resistant_megastructures',
    name: 'Arctic Megastructures',
    description: 'Massive floating platforms and structures',
    category: 'infrastructure',
    tier: 3,
    cost: { influencePoints: 45, economicOutput: 90, turnsToResearch: 5 },
    prerequisites: ['arctic_bases', 'nuclear_icebreakers'],
    effects: { economy: 8, defence: 10, garrison: 2 },
    flavor: 'Mobile cities on ice - the ultimate Arctic sovereignty statement.',
  },

  quantum_communications: {
    id: 'quantum_communications',
    name: 'Quantum Secure Network',
    description: 'Unhackable communications across the Arctic',
    category: 'infrastructure',
    tier: 3,
    cost: { influencePoints: 50, economicOutput: 60, turnsToResearch: 4 },
    prerequisites: ['satellite_network', 'intelligence_network'],
    effects: { defence: 6, intelligence: 25, influence: 3 },
    flavor: 'Command and control that adversaries cannot intercept.',
  },
};

/** Two answers to one question. Starting or finishing either closes the other for the match. */
export interface TechPair {
  ids: readonly [string, string];
  /** What the player reads about a closed half, by its id. */
  closed: Readonly<Record<string, string>>;
}

export const TECH_PAIRS: readonly TechPair[] = [
  {
    ids: ['polar_research_stations', 'listening_stations'],
    closed: {
      polar_research_stations: 'You put ears on the weather stations instead. The scientists have asked for their kettle back.',
      listening_stations: 'You opened the stations to everybody instead. The antennas now receive a children\'s choir.',
    },
  },
  {
    ids: ['nuclear_icebreakers', 'friendly_icebreakers'],
    closed: {
      nuclear_icebreakers: 'You bought them instead. The shipyard has sent a card.',
      friendly_icebreakers: 'You are building them yourself instead. Your friend has offered to come and watch.',
    },
  },
];

const pairOf = (id: string): TechPair | undefined => TECH_PAIRS.find(pair => pair.ids.includes(id));

/** The other half of a pair, or undefined. */
export const rivalTechOf = (id: string): string | undefined => pairOf(id)?.ids.find(other => other !== id);

/** Why this technology is closed for good: "You bought the icebreakers instead." Null when it is not. */
export const closedBy = (tech: Pick<TechState, 'researched' | 'currentResearch'>, id: string): string | null => {
  const rival = rivalTechOf(id);
  // An older match can know both halves, and what is known stays known.
  if (!rival || tech.researched.includes(id) || tech.currentResearch === id) return null;
  return tech.researched.includes(rival) || tech.currentResearch === rival ? pairOf(id)?.closed[id] ?? null : null;
};

/** Researched, or its counterpart is, where either will do as a base for something later. */
export const knows = (tech: Pick<TechState, 'researched'>, id: string): boolean => {
  const rival = rivalTechOf(id);
  return tech.researched.includes(id) || (rival !== undefined && tech.researched.includes(rival));
};

/** Who would sell and send ships: the power you get on with best. Null while you cooperate with nobody who has a harbour. */
export const shipSeller = (state: GameState): FactionId | null =>
  state.relations
    .filter(r => r.factions.includes(state.playerFaction) && r.tensionLevel === 'cooperation')
    .map(r => ({ id: r.factions.find(f => f !== state.playerFaction)!, tension: r.tensionValue }))
    .filter(({ id }) => id !== 'nato' && id !== 'indigenous')
    .sort((a, b) => a.tension - b.tension || a.id.localeCompare(b.id))[0]?.id ?? null;

/** True while the project under way stands still, because nobody is friendly enough to deliver. */
export const waitsForFriend = (state: GameState, tech: Pick<TechState, 'currentResearch'>): boolean =>
  tech.currentResearch === 'friendly_icebreakers' && shipSeller(state) === null;

// Initialize tech state for a faction
export const createInitialTechState = (): TechState => ({
  researched: [],
  currentResearch: null,
  researchProgress: 0,
  techPoints: 0,
});

// Get available technologies (those with all prerequisites met)
export const getAvailableTechs = (techState: TechState): Technology[] => {
  return Object.values(TECH_TREE).filter(tech => {
    // Already researched?
    if (techState.researched.includes(tech.id)) return false;

    // Currently researching?
    if (techState.currentResearch === tech.id) return false;

    // Decided the other way for good?
    if (closedBy(techState, tech.id) !== null) return false;

    // All prerequisites met?
    return tech.prerequisites.every(prereq => knows(techState, prereq));
  });
};

export const getTechsByTier = (tier: TechTier): Technology[] => Object.values(TECH_TREE).filter(tech => tech.tier === tier);

/** Turns a project takes in this match. */
export const turnsToResearch = (state: GameState, tech: Technology): number => researchTime(state, tech.cost.turnsToResearch, tech.tier === 3);

/** Turns that a modifier takes off. A project starts with them done. */
const headStart = (state: GameState, tech: Technology): number => tech.cost.turnsToResearch - turnsToResearch(state, tech);

// Start researching a technology
export const startResearch = (
  state: GameState,
  techState: TechState,
  techId: string
): { success: boolean; reason?: string } => {
  const tech = TECH_TREE[techId];
  if (!tech) {
    return { success: false, reason: 'Technology not found' };
  }

  // Check if already researched
  if (techState.researched.includes(techId)) {
    return { success: false, reason: 'Already researched' };
  }

  // One project at a time; replacing it silently would lose what was paid
  if (techState.currentResearch) {
    const current = TECH_TREE[techState.currentResearch]?.name ?? techState.currentResearch;
    return { success: false, reason: `Already researching ${current}` };
  }

  const closed = closedBy(techState, techId);
  if (closed) return { success: false, reason: closed };

  // Check prerequisites
  const prereqsMet = tech.prerequisites.every(p => knows(techState, p));
  if (!prereqsMet) {
    return { success: false, reason: 'Prerequisites not met' };
  }

  // Check costs
  const faction = state.factions[state.playerFaction];
  if (faction.resources.influencePoints < tech.cost.influencePoints) {
    return { success: false, reason: 'Insufficient influence points' };
  }
  if (faction.resources.economicOutput < tech.cost.economicOutput) {
    return { success: false, reason: 'Insufficient economic output' };
  }

  // Deduct costs
  faction.resources.influencePoints -= tech.cost.influencePoints;
  faction.resources.economicOutput -= tech.cost.economicOutput;

  // Start research
  techState.currentResearch = techId;
  // With a modifier the first turns are already behind it, so everything that counts turns stays right.
  techState.researchProgress = headStart(state, tech);

  return { success: true };
};

// Process research progress each turn
export const processResearch = (
  state: GameState,
  techState: TechState
): { completed: boolean; tech?: Technology } => {
  if (!techState.currentResearch) {
    return { completed: false };
  }

  const tech = TECH_TREE[techState.currentResearch];
  if (!tech) {
    techState.currentResearch = null;
    return { completed: false };
  }

  // Ships that nobody sends do not arrive.
  if (waitsForFriend(state, techState)) return { completed: false };

  // Advance progress
  techState.researchProgress++;

  // Check if complete
  if (techState.researchProgress >= tech.cost.turnsToResearch) {
    techState.researched.push(tech.id);
    syncTechs(state, techState);
    techState.currentResearch = null;
    techState.researchProgress = 0;
    return { completed: true, tech };
  }

  return { completed: false };
};

const EFFECTS: readonly (keyof TechBonuses)[] = [
  'attack', 'defence', 'garrison', 'intelligence', 'readiness', 'unitDiscount', 'economy', 'extraction', 'shipping',
  'resilience', 'icebreakers', 'influence', 'legitimacy', 'treaties', 'calm',
];

/** What these technologies add up to. */
export const sumBonuses = (techIds: readonly string[]): TechBonuses => {
  const total = Object.fromEntries(EFFECTS.map(key => [key, 0])) as unknown as TechBonuses;
  techIds.forEach(id => {
    const effects = TECH_TREE[id]?.effects;
    if (effects) EFFECTS.forEach(key => { total[key] += effects[key] ?? 0; });
  });
  return total;
};

const NONE: TechBonuses = Object.freeze(sumBonuses([]));

/** The bonuses of one power. Only the player researches, so a rival has none. */
export const techBonuses = (state: GameState, faction: FactionId): TechBonuses =>
  faction === state.playerFaction && state.techs?.length ? sumBonuses(state.techs) : NONE;

/**
 * Copies finished technologies into the match and hands out what comes once, on completion.
 * An older match without the copy gets everything it had already researched.
 */
export const syncTechs = (state: GameState, techState: TechState): void => {
  const known = state.techs ?? [];
  const fresh = techState.researched.filter(id => !known.includes(id));
  if (fresh.length === 0) return;
  state.techs = [...known, ...fresh];
  state.factions[state.playerFaction].resources.icebreakerCapacity += sumBonuses(fresh).icebreakers;
};

/** What finished technologies pay each turn. The caller applies the limits. */
export const applyTechEffects = (state: GameState, techState: TechState): void => {
  syncTechs(state, techState);
  const { economy, influence, legitimacy, readiness } = techBonuses(state, state.playerFaction);
  const { resources } = state.factions[state.playerFaction];
  resources.economicOutput += economy;
  resources.influencePoints += influence;
  // Never pulls a value down that something else has pushed past the limit.
  resources.legitimacy = Math.max(resources.legitimacy, Math.min(100, resources.legitimacy + legitimacy));
  resources.militaryReadiness = Math.max(resources.militaryReadiness, Math.min(100, resources.militaryReadiness + readiness));
};

/** Turns until the project under way is ready, the coming one included. 0 when the laboratories are idle. */
export const turnsLeft = (techState: TechState): number => {
  const tech = techState.currentResearch ? TECH_TREE[techState.currentResearch] : undefined;
  return tech ? tech.cost.turnsToResearch - techState.researchProgress : 0;
};

// Get research status summary
export const getResearchSummary = (techState: TechState): {
  totalResearched: number;
  totalTechs: number;
  percentComplete: number;
  currentTech: Technology | null;
  turnsRemaining: number;
  availableCount: number;
} => {
  const totalResearched = techState.researched.length;
  // Of each pair only one can be had, unless an older match already knows both.
  const halves = TECH_PAIRS.filter(({ ids }) => !ids.every(id => techState.researched.includes(id))).length;
  const totalTechs = Object.keys(TECH_TREE).length - halves;
  const currentTech = techState.currentResearch ? TECH_TREE[techState.currentResearch] : null;
  const turnsRemaining = turnsLeft(techState);
  const availableCount = getAvailableTechs(techState).length;

  return {
    totalResearched,
    totalTechs,
    percentComplete: Math.round((totalResearched / totalTechs) * 100),
    currentTech,
    turnsRemaining,
    availableCount,
  };
};

// Check if a technology has been researched
export const hasTech = (techState: TechState, techId: string): boolean => {
  return techState.researched.includes(techId);
};

// Cancel current research (refunds partial cost)
export const cancelResearch = (
  state: GameState,
  techState: TechState
): { success: boolean; refund?: { ip: number; eo: number } } => {
  if (!techState.currentResearch) {
    return { success: false };
  }

  const tech = TECH_TREE[techState.currentResearch];
  if (!tech) {
    techState.currentResearch = null;
    return { success: false };
  }

  // Calculate refund (50% of remaining turns proportion)
  const remainingProportion = 1 - (techState.researchProgress - headStart(state, tech)) / turnsToResearch(state, tech);
  const ipRefund = Math.round(tech.cost.influencePoints * remainingProportion * 0.5);
  const eoRefund = Math.round(tech.cost.economicOutput * remainingProportion * 0.5);

  // Apply refund
  const faction = state.factions[state.playerFaction];
  faction.resources.influencePoints += ipRefund;
  faction.resources.economicOutput += eoRefund;

  // Clear research
  techState.currentResearch = null;
  techState.researchProgress = 0;

  return { success: true, refund: { ip: ipRefund, eo: eoRefund } };
};
