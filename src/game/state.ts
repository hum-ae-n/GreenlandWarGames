import type { GameState, FactionId, BilateralRelation, TensionLevel, MilitaryUnitState, Resources } from '../types/game';
import { FACTIONS } from '../data/factions';
import { ZONES } from '../data/zones';
import { generateStartingUnits } from './military';
import { emit } from './events';
import { nuclearHeat, readinessFor, tensionPercent } from './drama';
import { flashpointPoints } from './flashpoints';
import { projectPoints } from './grandProjects';
import { trackOf } from './history';
import { newSeed, seedRng } from './rng';
import { RULES, refreshActionPoints } from './rules';

const STARTING_ICE = 75;

const TENSION_LEVELS: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

// Initial bilateral relations (2030 starting conditions)
const createInitialRelations = (): BilateralRelation[] => {
  const relations: BilateralRelation[] = [];
  const factionIds = Object.keys(FACTIONS) as FactionId[];

  // Create all bilateral pairs with default competition
  for (let i = 0; i < factionIds.length; i++) {
    for (let j = i + 1; j < factionIds.length; j++) {
      const f1 = factionIds[i];
      const f2 = factionIds[j];

      let tensionLevel: TensionLevel = 'competition';
      let tensionValue = 50;
      const treaties: string[] = [];

      // Set specific starting relationships
      if ((f1 === 'usa' && f2 === 'russia') || (f1 === 'russia' && f2 === 'usa')) {
        tensionLevel = 'confrontation';
        tensionValue = 60;
      } else if ((f1 === 'usa' && f2 === 'china') || (f1 === 'china' && f2 === 'usa')) {
        tensionLevel = 'confrontation';
        tensionValue = 55;
      } else if ((f1 === 'russia' && f2 === 'china') || (f1 === 'china' && f2 === 'russia')) {
        tensionLevel = 'cooperation';
        tensionValue = 30;
        treaties.push('Strategic Partnership');
      } else if ((f1 === 'usa' && f2 === 'canada') || (f1 === 'canada' && f2 === 'usa')) {
        tensionLevel = 'cooperation';
        tensionValue = 20;
        treaties.push('NORAD', 'NATO Ally');
      } else if ((f1 === 'usa' && f2 === 'norway') || (f1 === 'norway' && f2 === 'usa')) {
        tensionLevel = 'cooperation';
        tensionValue = 15;
        treaties.push('NATO Ally');
      } else if ((f1 === 'usa' && f2 === 'denmark') || (f1 === 'denmark' && f2 === 'usa')) {
        tensionLevel = 'cooperation';
        tensionValue = 25;
        treaties.push('NATO Ally', 'Thule Agreement');
      } else if (f2 === 'indigenous' || f1 === 'indigenous') {
        tensionLevel = 'cooperation';
        tensionValue = 40;
      } else if ((f1 === 'eu' && f2 === 'usa') || (f1 === 'usa' && f2 === 'eu')) {
        tensionLevel = 'cooperation';
        tensionValue = 30;
        treaties.push('NATO Partner', 'Transatlantic Accord');
      } else if ((f1 === 'eu' && f2 === 'russia') || (f1 === 'russia' && f2 === 'eu')) {
        tensionLevel = 'confrontation';
        tensionValue = 65;
      } else if ((f1 === 'eu' && f2 === 'china') || (f1 === 'china' && f2 === 'eu')) {
        tensionLevel = 'competition';
        tensionValue = 45;
      } else if ((f1 === 'eu' && f2 === 'norway') || (f1 === 'norway' && f2 === 'eu')) {
        tensionLevel = 'cooperation';
        tensionValue = 20;
        treaties.push('EEA Agreement');
      } else if ((f1 === 'eu' && f2 === 'denmark') || (f1 === 'denmark' && f2 === 'eu')) {
        tensionLevel = 'cooperation';
        tensionValue = 15;
        treaties.push('EU Member');
      }

      relations.push({
        factions: [f1, f2],
        tensionLevel,
        tensionValue,
        treaties,
        incidents: [],
      });
    }
  }

  return relations;
};

const STARTING_RELATIONS: readonly BilateralRelation[] = createInitialRelations();

/** The treaties that exist before anyone has done anything. Goals count only what is added to these. */
export const STARTING_TREATIES: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  STARTING_RELATIONS.map(r => [r.factions.join('|'), r.treaties])
);

/** How many of these powers the faction cooperates with before anyone has done anything. */
export const startingFriends = (faction: FactionId, others: readonly FactionId[]): number =>
  STARTING_RELATIONS.filter(r =>
    r.tensionLevel === 'cooperation' && r.factions.includes(faction) && r.factions.some(f => others.includes(f))).length;

const UNIT_FACTIONS: FactionId[] = ['usa', 'russia', 'china', 'eu', 'canada', 'norway', 'denmark'];

/** Builds a new match. The same faction and seed always give the same state. */
export const createInitialGameState = (playerFaction: FactionId, seed: number = newSeed()): GameState => {
  const state = createBaseState(playerFaction);
  seedRng(state, seed);
  state.militaryUnits = UNIT_FACTIONS.flatMap(f =>
    generateStartingUnits(state, f).map((u): MilitaryUnitState => ({
      id: u.id,
      type: u.type,
      owner: u.owner,
      location: u.location,
      strength: u.strength,
      experience: u.experience,
      morale: u.morale,
      status: u.status,
      stealthed: u.stealthed,
    }))
  );
  (Object.keys(state.factions) as FactionId[]).forEach(id => {
    state.factions[id].victoryPoints = calculateVictoryPoints(state, id);
  });
  const track = trackOf(state);
  track.heldZone = UNIT_FACTIONS.filter(id => state.factions[id].controlledZones.length > 0);
  state.nuclearReadiness = readinessFor(nuclearHeat(state).heat);
  track.lastReadiness = state.nuclearReadiness;
  refreshActionPoints(state);
  state.eventQueue = [];
  state.log = [];
  state.outcome = null;
  state.nuclearPrompt = null;
  state.blockedZones = {};
  return state;
};

const createBaseState = (playerFaction: FactionId): GameState => {
  return {
    turn: 1,
    year: 2030,
    season: 'summer',
    phase: 'planning',
    playerFaction,
    factions: JSON.parse(JSON.stringify(FACTIONS)),
    zones: JSON.parse(JSON.stringify(ZONES)),
    relations: createInitialRelations(),
    globalIceExtent: STARTING_ICE,
    gameOver: false,
    winner: null,
    // Military state
    militaryUnits: [],
    // Drama system state
    unlockedAchievements: [],
    activeCrisis: null,
    pendingDiscovery: null,
    pendingEnvironmentalEvent: null,
    nuclearReadiness: 'peacetime',
    // Reputation system - starts neutral/positive
    playerReputation: {
      militarism: 50,
      reliability: 70,
      diplomacy: 60,
      environmentalism: 50,
      humanRights: 60,
      economicFairness: 60,
      overallReputation: 60,
      treatiesBroken: 0,
      treatiesHonored: 0,
      warsDeclared: 0,
      peaceTreatiesSigned: 0,
      zonesConquered: 0,
      zonesLiberated: 0,
    },
  };
};

export const getTensionBetween = (
  state: GameState,
  f1: FactionId,
  f2: FactionId
): BilateralRelation | undefined => {
  return state.relations.find(
    r => (r.factions[0] === f1 && r.factions[1] === f2) ||
         (r.factions[0] === f2 && r.factions[1] === f1)
  );
};

const LEVEL_NAMES: Record<TensionLevel, string> = {
  cooperation: 'cooperation',
  competition: 'competition',
  confrontation: 'confrontation',
  crisis: 'crisis',
  conflict: 'open conflict',
};

/**
 * Changes tension and moves the level when it passes 0 or 100. The end of one level is the middle of the next,
 * and what is left of the change counts there, so calming by 15 calms by 15 wherever it starts.
 * Tells the player when their own relations shift.
 */
export const updateTension = (
  state: GameState,
  f1: FactionId,
  f2: FactionId,
  change: number
): void => {
  const relation = getTensionBetween(state, f1, f2);
  if (!relation || !change) return;

  const from = relation.tensionLevel;
  const index = TENSION_LEVELS.indexOf(from);
  relation.tensionValue += change;

  if (relation.tensionValue >= 100) {
    if (index < TENSION_LEVELS.length - 1) {
      relation.tensionLevel = TENSION_LEVELS[index + 1];
      relation.tensionValue = Math.min(99, relation.tensionValue - 50);
    } else {
      relation.tensionValue = 100;
    }
  } else if (relation.tensionValue <= 0) {
    if (index > 0) {
      relation.tensionLevel = TENSION_LEVELS[index - 1];
      relation.tensionValue = Math.max(1, relation.tensionValue + 50);
    } else {
      relation.tensionValue = 0;
    }
  }

  const to = relation.tensionLevel;
  if (to === from || !relation.factions.includes(state.playerFaction)) return;
  const other = relation.factions.find(f => f !== state.playerFaction)!;
  const name = state.factions[other].shortName;
  const worse = TENSION_LEVELS.indexOf(to) > index;
  emit(state, {
    kind: 'tension',
    actor: 'world',
    target: other,
    importance: to === 'crisis' || to === 'conflict' ? 3 : 2,
    title: worse ? `Relations with ${name} slide into ${LEVEL_NAMES[to]}` : `Relations with ${name} ease to ${LEVEL_NAMES[to]}`,
    text: `Tension with ${name} is now ${tensionPercent(to, relation.tensionValue)} of 100. It was ${LEVEL_NAMES[from]}, now it is ${LEVEL_NAMES[to]}.`,
    data: { with: other, from, to },
  });
};

const clamp = (n: number, max: number): number => Math.max(0, Math.min(max, n));

/** Keeps one faction inside every resource limit. */
export const capResources = (state: GameState, faction: FactionId): void => {
  const res = state.factions[faction].resources;
  res.influencePoints = clamp(res.influencePoints, RULES.influenceCap);
  res.economicOutput = clamp(res.economicOutput, RULES.economyCap);
  res.legitimacy = clamp(res.legitimacy, 100);
  res.militaryReadiness = clamp(res.militaryReadiness, 100);
};

/** Adds to a faction's resources and keeps every limit. */
export const addResources = (state: GameState, faction: FactionId, delta: Partial<Resources>): void => {
  const res = state.factions[faction].resources;
  (Object.keys(delta) as (keyof Resources)[]).forEach(key => {
    res[key] = Math.max(0, res[key] + (delta[key] ?? 0));
  });
  capResources(state, faction);
};

/** Ice lost (or, when negative, regained). It never returns above where the match began. */
export const meltIce = (state: GameState, amount: number): void => {
  state.globalIceExtent = Math.max(0, Math.min(STARTING_ICE, state.globalIceExtent - amount));
};

/**
 * The only way to change who owns a zone. Keeps every faction's zone list right.
 * Emits nothing: the caller knows whether this was a claim or a capture.
 */
export const setZoneController = (state: GameState, zoneId: string, owner: FactionId | null): void => {
  const zone = state.zones[zoneId];
  if (!zone) return;
  zone.controller = owner;
  zone.contestedBy = zone.contestedBy.filter(f => f !== owner);
  (Object.keys(state.factions) as FactionId[]).forEach(id => {
    const faction = state.factions[id];
    faction.controlledZones = faction.controlledZones.filter(z => z !== zoneId);
  });
  if (owner) state.factions[owner].controlledZones.push(zoneId);
};

export const getZoneControl = (state: GameState): Record<FactionId, number> => {
  const control: Record<FactionId, number> = {} as Record<FactionId, number>;
  const factionIds = Object.keys(FACTIONS) as FactionId[];

  factionIds.forEach(f => { control[f] = 0; });

  Object.values(state.zones).forEach(zone => {
    if (zone.controller) {
      control[zone.controller]++;
    }
  });

  return control;
};

/** Treaties this faction has signed during the match, leaving out partners it is now in crisis with. */
export const newTreaties = (state: GameState, faction: FactionId): number =>
  state.relations.reduce((total, r) => {
    if (!r.factions.includes(faction) || r.tensionLevel === 'crisis' || r.tensionLevel === 'conflict') return total;
    const before = STARTING_TREATIES[r.factions.join('|')] ?? [];
    return total + r.treaties.filter(name => !before.includes(name)).length;
  }, 0);

export const calculateVictoryPoints = (state: GameState, faction: FactionId): number => {
  let points = 0;
  const factionData = state.factions[faction];

  // Zone control points
  Object.values(state.zones).forEach(zone => {
    if (zone.controller === faction) {
      points += 10;
      points += zone.resources.shipping * 2;
      points += (zone.resources.oil + zone.resources.gas) * 1.5;
      if (zone.type === 'chokepoint') points += 20;
      if (ZONES[zone.id]?.controller !== faction) points += RULES.expansionPoints;
    }
  });

  // Resource bonuses
  points += factionData.resources.influencePoints * 0.5;
  points += factionData.resources.legitimacy * 0.3;

  points += newTreaties(state, faction) * RULES.treatyPoints;
  points += projectPoints(state, faction) + flashpointPoints(state, faction);

  return Math.round(points);
};
