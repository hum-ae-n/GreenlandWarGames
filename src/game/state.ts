import type { GameState, FactionId, BilateralRelation, TensionLevel, MilitaryUnitState, Resources } from '../types/game';
import { FACTIONS } from '../data/factions';
import { ZONES } from '../data/zones';
import { generateStartingUnits } from './military';
import { START_YEAR } from './calendar';
import { emit } from './events';
import { nuclearHeat, readinessFor, tensionHeat, tensionPercent } from './drama';
import { flashpointPoints } from './flashpoints';
import { projectPoints } from './grandProjects';
import { trackOf } from './history';
import { treatyWorth } from './modifiers';
import { newSeed, seedRng } from './rng';
import { MAJOR_FACTIONS, RULES, ambitionOf, peaceTalksOf, refreshActionPoints } from './rules';

const STARTING_ICE = 75;

const TENSION_LEVELS: TensionLevel[] = ['cooperation', 'competition', 'confrontation', 'crisis', 'conflict'];

/** A pair of powers on turn 1: the level, the tension within it, and the treaties between them. */
type Opening = readonly [a: FactionId, b: FactionId, level: TensionLevel, tension: number, ...treaties: string[]];

/** How any pair not named below begins. */
const USUAL_OPENING = { level: 'competition', tension: 50 } as const;

/**
 * Who starts the match on which terms, in summer 2027. The reasons are in docs/v3/GEOPOLITICS.md, GEO-05.
 * A name here is an alliance to the rules: units may pass, partners defend and lend ice pilots. Truces do not belong here.
 */
const OPENING_RELATIONS: readonly Opening[] = [
  ['usa', 'denmark', 'competition', 25, 'NATO Ally', 'Greenland Defence Agreement 1951', 'New York Agreement 2026'],
  ['usa', 'canada', 'cooperation', 55, 'NORAD', 'NATO Ally'],
  ['usa', 'norway', 'cooperation', 45, 'NATO Ally'],
  // One bad week from falling a level.
  ['usa', 'eu', 'cooperation', 75, 'NATO Partner', 'Transatlantic Accord'],
  ['usa', 'russia', 'confrontation', 40],
  ['usa', 'china', 'confrontation', 25],
  ['usa', 'nato', 'cooperation', 65],

  ['russia', 'eu', 'confrontation', 75],
  ['russia', 'norway', 'confrontation', 25],
  ['russia', 'nato', 'confrontation', 65],
  ['russia', 'china', 'cooperation', 35, 'Strategic Partnership'],

  ['eu', 'china', 'competition', 60],
  // Friends on paper. The paper is long: any easier and an EU led by the computer has its ninth treaty in no time.
  ['eu', 'canada', 'cooperation', 90, 'Northern Neighbourhood'],
  ['eu', 'norway', 'cooperation', 20, 'EEA Agreement'],
  ['eu', 'denmark', 'cooperation', 15, 'EU Member'],

  ['nato', 'canada', 'cooperation', 20],
  ['nato', 'norway', 'cooperation', 20],
  ['nato', 'denmark', 'cooperation', 20],
  ['nato', 'eu', 'cooperation', 20],

  ...(['usa', 'russia', 'china', 'eu', 'canada', 'denmark', 'norway', 'nato'] as const)
    .map((id): Opening => [id, 'indigenous', 'cooperation', 40]),
];

/** Treaties that older versions began with. Saves still hold them, and nobody signed them during the match. */
const RETIRED_TREATIES: readonly (readonly [a: FactionId, b: FactionId, name: string])[] = [
  ['usa', 'denmark', 'Thule Agreement'],
];

const joins = (f1: FactionId, f2: FactionId, a: FactionId, b: FactionId): boolean =>
  (a === f1 && b === f2) || (a === f2 && b === f1);

const createInitialRelations = (): BilateralRelation[] => {
  const ids = Object.keys(FACTIONS) as FactionId[];
  return ids.flatMap((f1, i) => ids.slice(i + 1).map((f2): BilateralRelation => {
    const [, , level, tension, ...treaties] = OPENING_RELATIONS.find(([a, b]) => joins(f1, f2, a, b))
      ?? [f1, f2, USUAL_OPENING.level, USUAL_OPENING.tension] as Opening;
    return { factions: [f1, f2], tensionLevel: level, tensionValue: tension, treaties, incidents: [] };
  }));
};

const STARTING_RELATIONS: readonly BilateralRelation[] = createInitialRelations();

/** The treaties that exist before anyone has done anything, in this version or an older one. Goals count only what is added to these. */
export const STARTING_TREATIES: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  STARTING_RELATIONS.map(({ factions: [f1, f2], treaties }) => [
    `${f1}|${f2}`, [...treaties, ...RETIRED_TREATIES.filter(([a, b]) => joins(f1, f2, a, b)).map(([, , name]) => name)],
  ])
);

/** How many of these powers the faction cooperates with before anyone has done anything. */
export const startingFriends = (faction: FactionId, others: readonly FactionId[]): number =>
  STARTING_RELATIONS.filter(r =>
    r.tensionLevel === 'cooperation' && r.factions.includes(faction) && r.factions.some(f => others.includes(f))).length;

/** How much warmer relations between this power and the other great powers are than on turn 1, in stored points. Below zero when they are worse. */
export const thawOf = (state: GameState, faction: FactionId): number =>
  STARTING_RELATIONS.reduce((sum, before) => {
    if (!before.factions.includes(faction) || !before.factions.every(f => MAJOR_FACTIONS.includes(f))) return sum;
    const now = getTensionBetween(state, ...before.factions);
    return now ? sum + tensionHeat(before.tensionLevel, before.tensionValue) - tensionHeat(now.tensionLevel, now.tensionValue) : sum;
  }, 0);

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
    year: START_YEAR,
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

/** How many times a calming step between these two counts: more than once when one of two great powers has declared that it wants to win by peace. */
const peaceFactor = (state: GameState, a: FactionId, b: FactionId): number =>
  (MAJOR_FACTIONS.includes(a) && MAJOR_FACTIONS.includes(b)
    ? Math.max(1, ...[a, b].filter(f => ambitionOf(state, f)?.id === 'nobel_peace').map(peaceTalksOf)) : 1);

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
  const step = change < 0 ? change * peaceFactor(state, f1, f2) : change;

  const from = relation.tensionLevel;
  const index = TENSION_LEVELS.indexOf(from);
  relation.tensionValue += step;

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

  points += newTreaties(state, faction) * treatyWorth(state, RULES.treatyPoints);
  points += projectPoints(state, faction) + flashpointPoints(state, faction);

  return Math.round(points);
};
