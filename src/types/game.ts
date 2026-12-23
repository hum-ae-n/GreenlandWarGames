// Core game types for Arctic Dominion

export type FactionId = 'usa' | 'russia' | 'china' | 'eu' | 'canada' | 'denmark' | 'norway' | 'nato' | 'indigenous';

export type ZoneType = 'territorial' | 'eez' | 'continental_shelf' | 'international' | 'chokepoint';

export type TensionLevel = 'cooperation' | 'competition' | 'confrontation' | 'crisis' | 'conflict';

export type Season = 'winter' | 'summer';

export type ActionCategory = 'diplomatic' | 'economic' | 'military' | 'covert';

export type GamePhase = 'events' | 'planning' | 'action' | 'resolution' | 'assessment';

export interface Resources {
  influencePoints: number;      // Political capital
  economicOutput: number;       // GDP-derived funding
  icebreakerCapacity: number;   // Movement freedom in ice
  militaryReadiness: number;    // Force projection (0-100)
  legitimacy: number;           // International/domestic support (0-100)
}

export interface Faction {
  id: FactionId;
  name: string;
  shortName: string;
  color: string;
  resources: Resources;
  isPlayable: boolean;
  description: string;
  specialMechanic: string;
  controlledZones: string[];    // Zone IDs
  victoryPoints: number;
}

export interface HexCoord {
  q: number;  // Column
  r: number;  // Row
}

export interface MapZone {
  id: string;
  name: string;
  type: ZoneType;
  hex: HexCoord;
  controller: FactionId | null;
  contestedBy: FactionId[];
  resources: {
    oil: number;          // 0-10 richness
    gas: number;
    minerals: number;
    fish: number;
    shipping: number;     // Strategic shipping value
  };
  iceMonths: number;      // Months per year with ice cover (0-12)
  militaryPresence: Partial<Record<FactionId, number>>;
}

export interface BilateralRelation {
  factions: [FactionId, FactionId];
  tensionLevel: TensionLevel;
  tensionValue: number;   // 0-100 within current level
  treaties: string[];
  incidents: string[];
}

export interface GameState {
  turn: number;
  year: number;
  season: Season;
  phase: GamePhase;
  playerFaction: FactionId;
  factions: Record<FactionId, Faction>;
  zones: Record<string, MapZone>;
  relations: BilateralRelation[];
  globalIceExtent: number;      // 0-100, decreases over time
  gameOver: boolean;
  winner: FactionId | null;
  militaryUnits: MilitaryUnitState[];
  // Drama system additions
  unlockedAchievements: string[];
  activeCrisis: CrisisEventState | null;
  pendingDiscovery: ResourceDiscoveryState | null;
  pendingEnvironmentalEvent: EnvironmentalEventState | null;
  nuclearReadiness: NuclearReadinessLevel;
  // Reputation system
  playerReputation: PlayerReputation | null;
}

// Economic system types
export type TradeDealType =
  | 'resource_exchange'
  | 'shipping_rights'
  | 'technology_sharing'
  | 'joint_development'
  | 'military_access'
  | 'energy_contract';

export type SanctionType =
  | 'trade_embargo'
  | 'sector_sanctions'
  | 'financial_sanctions'
  | 'technology_ban'
  | 'shipping_ban';

// Player reputation tracking
export interface PlayerReputation {
  militarism: number;        // 0-100 - Are you aggressive or peaceful?
  reliability: number;       // 0-100 - Do you keep your word?
  diplomacy: number;         // 0-100 - Are you a good negotiator?
  environmentalism: number;  // 0-100 - Do you protect the Arctic?
  humanRights: number;       // 0-100 - Do you respect indigenous rights?
  economicFairness: number;  // 0-100 - Are your trade practices fair?
  overallReputation: number; // Calculated from above
  treatiesBroken: number;
  treatiesHonored: number;
  warsDeclared: number;
  peaceTreatiesSigned: number;
  zonesConquered: number;
  zonesLiberated: number;
}

// Drama state types
export type NuclearReadinessLevel = 'peacetime' | 'elevated' | 'defcon3' | 'defcon2' | 'defcon1';

export interface CrisisEventState {
  id: string;
  type: string;
  title: string;
  description: string;
  instigator?: FactionId;
  targetZone?: string;
  urgency: 'immediate' | 'urgent' | 'developing';
  choices: CrisisChoiceState[];
  turnsToRespond: number;
}

export interface CrisisChoiceState {
  id: string;
  label: string;
  description: string;
  consequences: Record<string, unknown>;
  successChance?: number;
  failureConsequences?: Record<string, unknown>;
}

export interface ResourceDiscoveryState {
  id: string;
  name: string;
  description: string;
  zoneId: string;
  bonus: {
    oil?: number;
    gas?: number;
    minerals?: number;
    shipping?: number;
  };
  economicBonus?: number;
}

export interface EnvironmentalEventState {
  id: string;
  name: string;
  description: string;
  effects: {
    globalIceMelt?: number;
    zoneEffects?: { zoneId: string; blocked: boolean; turns: number }[];
    unitEffects?: { factionId: FactionId; damagePercent: number }[];
  };
}

// Military state types
export interface MilitaryUnitState {
  id: string;
  type: string;
  owner: FactionId;
  location: string;
  strength: number;
  experience: number;
  morale: number;
  status: 'ready' | 'deployed' | 'damaged' | 'destroyed';
  stealthed?: boolean;
}
