// What a faction may do with its forces, and what happens when it does.
// Every function takes the acting faction, so the player and the rivals share one set of rules.
import type { FactionId, GameState, MapZone, MilitaryUnitState, NuclearReadinessLevel } from '../types/game';
import { ZONES } from '../data/zones';
import { neighborsOf, pathBetween, zoneDistance, zonesWithin } from './adjacency';
import { emit } from './events';
import type { BattleLoss, BattleReport, Importance } from './events';
import {
  ATTACK_TECH, OPERATION_SPECS, STANCES, UNIT_SPECS, attackerReasons, battleOdds, battleOutlook, defensePower, estimateBattle, fightBattle,
  garrisonOf, isAlive, openResistance, setStrength, unitSpec,
} from './military';
import { extraReach, invadesSlowly, unitPriceFactor } from './signatures';
import { skyPower } from './orbit';
import { techBonuses } from './technology';
import type { TechBonuses } from './technology';
import { ICE, iceView, isLockedFor } from './ice';
import type { BattleReason, BattleSetup, HomeDefence, OperationStance, OperationType, UnitType } from './military';
import { movePrice, operationPrice, unitPrice } from './modifiers';
import { nextId } from './rng';
import { orderTension } from './reputation';
import { RULES, apAllowance, apOf, canPay, canRepeat, isBlocked, keepBill, markUsed, onceKey, pay, promiseProblem, repeatPrice } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview } from './session';
import { getTensionBetween, setZoneController, updateTension } from './state';
import { unlockAchievement } from './turns';
import { canSee, estimatePower, knownForces } from './visibility';

// ---------------------------------------------------------------- types and state

export interface Blockade {
  id: string;
  zoneId: string;
  by: FactionId;
  target: FactionId;
  unitIds: string[];
  /** Turns it will still charge. */
  turnsLeft: number;
  /** Economy the target loses each turn. */
  drain: number;
}

declare module '../types/game' {
  interface GameState {
    blockades?: Blockade[];
    /** Treaties torn up by an attack this turn. Rivals remember them. */
    brokenTreaties?: { turn: number; by: FactionId; with: FactionId }[];
    /** Reserves left in homeland zones that have been fought over, in garrison points. A missing zone has them all. */
    homeReserves?: Record<string, number>;
  }
}

export interface OperationOrder {
  operation: OperationType;
  unitIds: string[];
  zoneId: string;
  target?: FactionId;
  /** How hard to push in a battle. Missing means 'standard'. */
  stance?: OperationStance;
}

export interface TensionChange {
  faction: FactionId;
  amount: number;
}

export interface OperationPreview extends CommandPreview {
  /** Attacker's win chance, 0-100. 100 when nobody can resist. */
  odds: number;
  /** Lowest and highest chance when the defenders are not fully known. Set by previewOperation only. */
  oddsRange?: [number, number];
  factors: string[];
  /** Who the order is aimed at, once worked out from the zone. */
  target: FactionId | null;
  /** True when carrying it out means a battle. */
  battle: boolean;
  /** Everyone whose tension with the actor changes, the target first. Exactly what is charged. */
  tension: TensionChange[];
  /** Things worth knowing before confirming. */
  warnings: string[];
}

/** An order as one power sees it. Holds nothing that power could not know. */
export interface OperationOutlook extends OperationPreview {
  /** False when the forces in the zone are an estimate. */
  known: boolean;
  /** Up to three, biggest first, and technology when it counts. */
  reasons: BattleReason[];
  /** Share of its strength each side can expect to lose, in percent, lowest and highest. Null without a battle. */
  losses: { own: [number, number]; enemy: [number, number] } | null;
  /** What changes if it works, and what is left if it does not. */
  gain: string;
  setback: string | null;
}

export const BLOCKADE_TURNS = 2;
/** Garrison a zone grows back to by itself, one point a turn. */
export const GARRISON_BASE = 10;
/** The same with this power's technologies. */
export const garrisonGoal = (state: GameState, faction: FactionId, tech: TechBonuses = techBonuses(state, faction)): number =>
  GARRISON_BASE + tech.garrison;
const GARRISON_AFTER_CAPTURE = 4;
/** Reserves a power can call up in a zone it has held from the start, in garrison points. They come back 2 a turn. */
const RESERVES = { great: 23, small: 26 } as const;
/** Nobody can stay on alert for ever: from this turn on every homeland can call up one point less each turn, down to the last. */
const RESERVES_TIRE = { from: 5, floor: 10 } as const;
const RESERVES_BACK = 2;
/** Reserves worn down by a battle over the zone, whoever wins it. */
const RESERVES_LOST = { strikeHit: 8, strikeMissed: 3, invasionBeaten: 6 } as const;
/** At most this many treaty partners send help. */
const PARTNERS_MOST = 2;
const RECOVERY_HOME = 10;
const RECOVERY_AWAY = 5;
const WITHDRAWAL_REPAIR = 15;

const NUCLEAR_LEVELS: NuclearReadinessLevel[] = ['peacetime', 'elevated', 'defcon3', 'defcon2', 'defcon1'];

const isCombat = (operation: OperationType): boolean =>
  operation === 'invasion' || operation === 'strike' || operation === 'intercept' || operation === 'blockade';

/** Economy a blockade of this zone takes from its owner each turn. */
export const blockadeDrain = (zone: MapZone): number => 8 + Math.round(zone.resources.shipping);

export const blockadeAt = (state: GameState, zoneId: string): Blockade | undefined =>
  state.blockades?.find(b => b.zoneId === zoneId);

const nameOf = (state: GameState, faction: FactionId): string => state.factions[faction].shortName;

const joinNames = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

const treatiesBetween = (state: GameState, a: FactionId, b: FactionId): string[] =>
  getTensionBetween(state, a, b)?.treaties ?? [];

export const hasTreaty = (state: GameState, a: FactionId, b: FactionId): boolean =>
  a !== b && treatiesBetween(state, a, b).length > 0;

const partnersOf = (state: GameState, faction: FactionId, except: FactionId): FactionId[] =>
  state.relations
    .filter(r => r.treaties.length > 0 && r.factions.includes(faction) && !r.factions.includes(except))
    .map(r => (r.factions[0] === faction ? r.factions[1] : r.factions[0]));

const GREAT_POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** All the reserves of a homeland zone this turn, when nobody has fought over it. */
export const fullReserves = (state: GameState, faction: FactionId): number =>
  Math.max(RESERVES_TIRE.floor, (GREAT_POWERS.includes(faction) ? RESERVES.great : RESERVES.small) - Math.max(0, state.turn - RESERVES_TIRE.from));

/**
 * What stands behind a zone its owner has held since the match began, or null for any other zone. Reserves and pledges
 * of help are public. Partners that are friendly with the attacker stay out of it.
 */
export const homeDefence = (state: GameState, zoneId: string, attacker?: FactionId): (HomeDefence & { full: number }) | null => {
  const owner = state.zones[zoneId]?.controller;
  if (!owner || ZONES[zoneId]?.controller !== owner) return null;
  const partners = state.relations
    .filter(r => r.factions.includes(owner) && r.treaties.length > 0 && r.tensionLevel === 'cooperation')
    .map(r => (r.factions[0] === owner ? r.factions[1] : r.factions[0]))
    .filter(f => f !== attacker && !(attacker && hasTreaty(state, attacker, f)))
    .slice(0, PARTNERS_MOST);
  const full = fullReserves(state, owner);
  return { full, reserves: Math.min(full, state.homeReserves?.[zoneId] ?? full), partners: partners.map(f => nameOf(state, f)) };
};

const wearReserves = (state: GameState, zoneId: string, points: number): void => {
  const home = homeDefence(state, zoneId);
  if (home) state.homeReserves = { ...state.homeReserves, [zoneId]: Math.max(0, home.reserves - points) };
};

/** Own zones and zones of treaty partners. */
export const isFriendlyZone = (state: GameState, actor: FactionId, zoneId: string): boolean => {
  const owner = state.zones[zoneId]?.controller;
  return !!owner && (owner === actor || hasTreaty(state, actor, owner));
};

export const unitsOf = (state: GameState, faction: FactionId): MilitaryUnitState[] =>
  state.militaryUnits.filter(u => u.owner === faction && isAlive(u));

export const unitsAt = (state: GameState, zoneId: string, faction?: FactionId): MilitaryUnitState[] =>
  state.militaryUnits.filter(u => u.location === zoneId && isAlive(u) && (!faction || u.owner === faction));

const findUnits = (state: GameState, actor: FactionId, ids: string[]): MilitaryUnitState[] =>
  [...new Set(ids)]
    .map(id => state.militaryUnits.find(u => u.id === id))
    .filter((u): u is MilitaryUnitState => !!u && u.owner === actor && isAlive(u));

// ---------------------------------------------------------------- targets and range

/** Enemies that could be fought in a zone: the owner first, then anyone else with units there, largest force first. */
export const targetsIn = (state: GameState, actor: FactionId, zoneId: string): FactionId[] => {
  const owner = state.zones[zoneId]?.controller;
  const counts = new Map<FactionId, number>();
  unitsAt(state, zoneId).forEach(u => {
    if (u.owner !== actor) counts.set(u.owner, (counts.get(u.owner) ?? 0) + 1);
  });
  const present = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  return owner && owner !== actor ? [owner, ...present.filter(id => id !== owner)] : present;
};

const defaultTarget = (state: GameState, actor: FactionId, operation: OperationType, zoneId: string): FactionId | null => {
  const owner = state.zones[zoneId]?.controller ?? null;
  if (operation === 'defense' || operation === 'evacuation') return null;
  if (operation === 'patrol') return owner && owner !== actor && !hasTreaty(state, actor, owner) ? owner : null;
  if (operation === 'intercept') {
    const blockader = blockadeAt(state, zoneId)?.by;
    if (blockader && blockader !== actor) return blockader;
    const present = targetsIn(state, actor, zoneId).filter(id => unitsAt(state, zoneId, id).length > 0);
    return present.find(id => !hasTreaty(state, actor, id)) ?? present[0] ?? null;
  }
  return targetsIn(state, actor, zoneId)[0] ?? null;
};

/** Steps this unit can cover for an operation. Missile batteries fire from where they stand. */
export const rangeFor = (unit: { type: string; extraReach?: number }, operation?: OperationType): number => {
  const spec = unitSpec(unit);
  if (operation === 'nuclear_alert' || operation === 'evacuation') return Infinity;
  if (spec.strikeRange !== undefined && (operation === 'strike' || operation === 'invasion')) return spec.strikeRange;
  return spec.mobility + (unit.extraReach ?? 0);
};

/** Units a carrier group sends further: everything that sails or flies. */
export const ridesAlong = (unit: { type: string }): boolean => unitSpec(unit).naval || unit.type === 'aircraft';

/** Why the ice keeps this unit out of a zone, or null. Only surface fleets mind it, and those already there may stay. */
const iceProblem = (state: GameState, unit: MilitaryUnitState, zoneId: string): string | null =>
  ICE.stops.ships && unit.type === 'surface_fleet' && unit.location !== zoneId && isLockedFor(state, unit.owner, zoneId)
    ? iceView(state, unit.owner, zoneId).text : null;

/** Orders that take a unit into the zone without a fight. Attacks and the way home are never stopped by ice. */
const SAILS_IN: readonly OperationType[] = ['patrol', 'defense'];

/** Why this unit cannot join the operation, or null when it can. */
export const unitProblem = (
  state: GameState, operation: OperationType, unit: MilitaryUnitState, zoneId: string,
): string | null => {
  const spec = OPERATION_SPECS[operation];
  const name = UNIT_SPECS[unit.type as UnitType].name;
  if (!isAlive(unit)) return `${name} is lost.`;
  if (unit.acted) return `${name} has already acted this turn.`;
  if (!spec.allowedUnits.includes(unit.type as UnitType)) return `${name} cannot take part in this operation.`;
  if (unit.status === 'damaged' && operation !== 'evacuation' && operation !== 'defense') {
    return `${name} is too damaged (${unit.strength}% strength).`;
  }
  const steps = zoneDistance(unit.location, zoneId);
  const range = rangeFor(unit, operation);
  if (steps > range) {
    return range === 0
      ? `${name} cannot move from ${state.zones[unit.location].name}.`
      : `${name} is ${steps} zones away and reaches ${range}.`;
  }
  return SAILS_IN.includes(operation) ? iceProblem(state, unit, zoneId) : null;
};

export const eligibleUnits = (
  state: GameState, actor: FactionId, operation: OperationType, zoneId: string,
): MilitaryUnitState[] => unitsOf(state, actor).filter(u => unitProblem(state, operation, u, zoneId) === null);

// ---------------------------------------------------------------- operations

const operationCost = (state: GameState, actor: FactionId, operation: OperationType): ActionCost => {
  const legitimacyCost = operationPrice(state, OPERATION_SPECS[operation].legitimacyCost);
  return {
    ap: operation !== 'invasion' ? RULES.operationAp
      : invadesSlowly(actor) ? Math.max(RULES.invasionAp, apAllowance(state, actor)) : RULES.invasionAp,
    ...(legitimacyCost > 0 ? { legitimacy: legitimacyCost } : {}),
  };
};

/**
 * The zone as the attackers find it. The battle maths slow a surface fleet where the ice is heavy, and what is heavy
 * depends on the season and on the attacker's icebreakers.
 */
const underIce = (state: GameState, actor: FactionId, zone: MapZone): MapZone =>
  ({ ...zone, iceMonths: ICE.slowsAttacks && isLockedFor(state, actor, zone.id) ? 12 : 0 });

export const battleSetup = (
  state: GameState, actor: FactionId, operation: OperationType,
  units: MilitaryUnitState[], zone: MapZone, target: FactionId, stance?: OperationStance,
): BattleSetup => {
  const defenders = unitsAt(state, zone.id, target);
  const holdsGround = zone.controller === target && (operation === 'invasion' || operation === 'strike');
  return {
    attacker: { units, readiness: state.factions[actor].resources.militaryReadiness, tech: techBonuses(state, actor).attack, sky: skyPower(state, actor, zone.id) },
    defender: {
      // Only warships can contest a blockade at sea.
      units: operation === 'blockade' ? defenders.filter(u => unitSpec(u).naval) : defenders,
      readiness: state.factions[target].resources.militaryReadiness,
      garrison: holdsGround ? garrisonOf(zone, target) : 0,
      homeland: operation === 'invasion' ? homeDefence(state, zone.id, actor) ?? undefined : undefined,
      tech: techBonuses(state, target).defence,
      sky: skyPower(state, target, zone.id),
    },
    zone: underIce(state, actor, zone),
    stance,
  };
};

const tensionFor = (
  state: GameState, actor: FactionId, operation: OperationType,
  units: MilitaryUnitState[], zoneId: string, target: FactionId | null,
): TensionChange[] => {
  const spec = OPERATION_SPECS[operation];
  if (operation === 'evacuation') {
    const left = units
      .filter(u => u.location !== zoneId && !isFriendlyZone(state, actor, u.location))
      .map(u => state.zones[u.location].controller)
      .filter((owner): owner is FactionId => owner !== null);
    return [...new Set(left)].map(faction => ({ faction, amount: spec.tensionCost }));
  }
  if (!target || spec.tensionCost === 0) return [];
  const partners = spec.partnerTension > 0 ? partnersOf(state, target, actor) : [];
  return [
    { faction: target, amount: orderTension(state, actor, spec.tensionCost, true) },
    ...partners.map(faction => ({ faction, amount: orderTension(state, actor, spec.partnerTension, true) })),
  ];
};

/** Rules about the zone and the target, before anything about units or money. */
const targetProblem = (
  state: GameState, actor: FactionId, operation: OperationType, zone: MapZone, target: FactionId | null,
): string | null => {
  const owner = zone.controller;
  if (operation === 'patrol') return null;
  if (operation === 'defense' || operation === 'evacuation') {
    return isFriendlyZone(state, actor, zone.id) ? null : `${zone.name} is not yours or a treaty partner's.`;
  }
  if (operation === 'invasion' && owner === actor) return `You already control ${zone.name}.`;
  if (!target) {
    if (operation === 'invasion' && !owner) return `Nobody holds ${zone.name}. Claim it instead.`;
    return owner === actor ? `No foreign forces in ${zone.name}.` : `There is nobody to fight in ${zone.name}.`;
  }
  const name = nameOf(state, target);
  if (target === actor) return 'You cannot target yourself.';
  const promised = operation === 'invasion' || operation === 'strike' || operation === 'blockade' ? promiseProblem(state, actor, zone.id) : null;
  if (promised) return promised;
  if (!targetsIn(state, actor, zone.id).includes(target)) return `${name} has nothing in ${zone.name}.`;
  const units = unitsAt(state, zone.id, target);
  switch (operation) {
    case 'invasion':
      return owner && owner !== target
        ? `${nameOf(state, owner)} controls ${zone.name}. To hit ${name} there, intercept or strike.`
        : null;
    case 'intercept':
      return units.length === 0 ? `${name} has no units in ${zone.name} to intercept.` : null;
    case 'strike':
      if (units.length > 0 || (owner === target && garrisonOf(zone) > 0)) return null;
      // A refusal would tell the player for free that the zone is empty. Rivals plan with the true values.
      return owner === target && actor === state.playerFaction && !canSee(state, actor, zone.id)
        ? null
        : `There is nothing left to hit in ${zone.name}.`;
    case 'blockade':
      if (owner !== target) return `Only the owner of ${zone.name} can be blockaded.`;
      return blockadeAt(state, zone.id) ? `${zone.name} is already blockaded.` : null;
    case 'nuclear_alert':
      return getTensionBetween(state, actor, target)?.tensionLevel === 'conflict'
        ? null
        : `Only possible in open conflict with ${name}.`;
    default:
      return null;
  }
};

const forceProblem = (
  state: GameState, actor: FactionId, order: OperationOrder, units: MilitaryUnitState[], zone: MapZone,
): string | null => {
  const spec = OPERATION_SPECS[order.operation];
  if (units.length !== new Set(order.unitIds).size) return 'One of the chosen units is not available.';
  const blocked = units.map(u => unitProblem(state, order.operation, u, order.zoneId)).find(p => p !== null);
  if (blocked) return blocked;
  if (!units.some(u => spec.requiredUnits.includes(u.type as UnitType))) {
    if (units.length === 0) return 'Choose at least one unit.';
    return `Needs ${spec.requiredUnits.map(t => UNIT_SPECS[t].name).join(' or ')}.`;
  }
  if (units.length < spec.minUnits) return `Needs at least ${spec.minUnits} units.`;
  if (order.operation === 'evacuation') {
    const useful = units.every(u => u.location !== zone.id);
    if (!useful) return `Some of these units are already in ${zone.name}.`;
    const away = units.every(u => state.zones[u.location].controller !== actor || u.status === 'damaged');
    if (!away) return 'Only damaged units or units outside your own zones can be withdrawn.';
  }
  if (order.operation === 'defense' && units.every(u => u.entrenched && u.location === zone.id)) {
    return 'These units are already dug in.';
  }
  return null;
};

/** Why the price cannot be paid. An invasion says how many action points it needs, since it needs more than one. */
const priceProblem = (state: GameState, actor: FactionId, cost: ActionCost): string | undefined => {
  const left = apOf(state, actor);
  if (cost.ap < 2 || left < 1 || left >= cost.ap) return canPay(state, actor, cost).reason;
  return invadesSlowly(actor)
    ? `An invasion takes all ${cost.ap} action points of a turn, and you have ${left} left. Give this order first next turn.`
    : `An invasion takes ${cost.ap} action points, and you have ${left} left.`;
};

/**
 * Pure. What an order costs, how likely it is to work and whether it is allowed.
 * Uses the true values: show the player `previewOperation` instead.
 */
export const checkOperation = (state: GameState, actor: FactionId, order: OperationOrder): OperationPreview => {
  const zone = state.zones[order.zoneId];
  const cost = operationCost(state, actor, order.operation);
  if (!zone) {
    return {
      ok: false, reason: 'Unknown zone.', cost, odds: 0, factors: [], target: null, battle: false, tension: [], warnings: [],
    };
  }
  const { operation } = order;
  const target = order.target ?? defaultTarget(state, actor, operation, order.zoneId);
  const units = findUnits(state, actor, order.unitIds);

  const wrongTarget = isBlocked(state, zone.id)
    ? `Weather has closed ${zone.name}. No operation is possible there.`
    : targetProblem(state, actor, operation, zone, target);

  let odds = 100;
  let factors: string[] = [];
  let battle = false;
  if (target && !wrongTarget && isCombat(operation)) {
    const setup = battleSetup(state, actor, operation, units, zone, target, order.stance);
    battle = operation !== 'blockade' || setup.defender.units.length > 0;
    if (battle) ({ odds, factors } = estimateBattle(setup));
    else factors = ['No warships here to resist', `Costs ${nameOf(state, target)} ${blockadeDrain(zone)} economy a turn`];
  }

  const warnings: string[] = [];
  if (target && !wrongTarget && (isCombat(operation) || operation === 'nuclear_alert') && hasTreaty(state, actor, target)) {
    warnings.push(`This tears up your treaty with ${nameOf(state, target)}: ${treatiesBetween(state, actor, target).join(', ')}.`);
  }
  if (operation === 'evacuation' && zone.controller !== actor) warnings.push(`${zone.name} belongs to a treaty partner.`);

  const reason = wrongTarget ?? forceProblem(state, actor, order, units, zone) ?? priceProblem(state, actor, cost);
  return {
    ok: !reason,
    reason: reason ?? undefined,
    cost, odds, factors, target, battle, warnings,
    tension: wrongTarget ? [] : tensionFor(state, actor, operation, units, zone.id, target),
  };
};

/** Powers the viewer knows it could fight in a zone. In a hidden zone that is only the owner. */
export const knownTargets = (state: GameState, viewer: FactionId, zoneId: string): FactionId[] => {
  if (canSee(state, viewer, zoneId)) return targetsIn(state, viewer, zoneId);
  const owner = state.zones[zoneId]?.controller;
  return owner && owner !== viewer ? [owner] : [];
};

const percentRange = (a: number, b: number): [number, number] => {
  const low = Math.min(Math.round(a), Math.round(b));
  return [low, Math.max(Math.round(a), Math.round(b))];
};

const outcomeWords = (
  state: GameState, viewer: FactionId, operation: OperationType, zone: MapZone, target: FactionId | null,
): { gain: string; setback: string | null } => {
  const foe = target ? nameOf(state, target) : 'the enemy';
  const kept = 'You still pay the full cost.';
  switch (operation) {
    case 'invasion':
      return {
        gain: `${zone.name} is yours, with a garrison of ${GARRISON_AFTER_CAPTURE}. ${foe}'s survivors fall back.`,
        setback: `${foe} keeps the zone. ${kept}`,
      };
    case 'strike':
      return {
        gain: `The garrison loses 3 to 6 points and ${foe}'s units take heavy damage. ${foe} keeps the zone.${
          homeDefence(state, zone.id) ? ` Its reserves there lose ${RESERVES_LOST.strikeHit}.` : ''}`,
        setback: `Little damage is done. ${kept}`,
      };
    case 'blockade':
      return {
        gain: `${foe} loses ${blockadeDrain(zone)} economy a turn for ${BLOCKADE_TURNS} turns.`,
        setback: `The sea lanes stay open. ${kept}`,
      };
    case 'intercept': {
      const blockade = blockadeAt(state, zone.id);
      const lifted = blockade && blockade.by === target ? ` The blockade of ${zone.name} ends.` : '';
      return { gain: `${foe}'s units are driven out of ${zone.name}.${lifted}`, setback: `They stay where they are. ${kept}` };
    }
    case 'patrol':
      return {
        gain: `Crews gain 8 experience, foreign submarines are exposed and you see ${zone.name} while they stay.`,
        setback: null,
      };
    case 'defense':
      return { gain: 'These units defend 30% better until they next act.', setback: null };
    case 'evacuation':
      return {
        gain: `They come ${zone.controller === viewer ? 'home' : 'to safety'} and regain ${WITHDRAWAL_REPAIR} strength.`,
        setback: null,
      };
    case 'nuclear_alert':
      return { gain: `${foe} loses 20 influence and lifts its blockades against you. Nuclear readiness rises.`, setback: null };
  }
};

/** Intelligence narrows an estimate by at most this much, in percent: some doubt always stays. */
export const INTELLIGENCE_MOST = 80;

/**
 * The lowest and highest resistance the viewer has to reckon with. What is public counts in full.
 * Better intelligence moves both ends towards the truth, which always stays between them.
 */
const estimateResistance = (
  state: GameState, viewer: FactionId, setup: BattleSetup, operation: OperationType, tech: TechBonuses = techBonuses(state, viewer),
): [number, number] => {
  const open = openResistance(setup);
  const truth = defensePower(setup) - open;
  const share = Math.min(INTELLIGENCE_MOST, tech.intelligence) / 100;
  const [low, high] = estimatePower(state, setup.zone.id, operation, truth);
  return [open + low + (truth - low) * share, open + high - (high - truth) * share];
};

/** What a battle against forces the viewer cannot see may look like. */
const guessBattle = (
  state: GameState, viewer: FactionId, setup: BattleSetup, operation: OperationType,
): Pick<OperationOutlook, 'odds' | 'oddsRange' | 'factors' | 'reasons' | 'losses'> => {
  const { zone } = setup;
  const [weakest, strongest] = estimateResistance(state, viewer, setup, operation);
  const best = battleOutlook(setup, weakest);
  const worst = battleOutlook(setup, strongest);
  const forces = knownForces(state, viewer, zone.id);
  const span = ([low, high]: [number, number], unit: string): string => `${low} to ${high} ${unit}`;
  const unseen: BattleReason[] = [
    ...(operation === 'invasion' || operation === 'strike'
      ? [{ label: `Garrison about ${span(forces.garrison, '')}`.trim(), change: null, helps: false }]
      : []),
    { label: span(forces.units, operation === 'blockade' ? 'units, maybe warships' : 'units'), change: null, helps: false },
  ];
  const { homeland } = setup.defender;
  if (homeland) unseen.unshift({ label: `Homeland, reserves of ${homeland.reserves}`, change: null, helps: false });
  const own = attackerReasons(setup, (weakest + strongest) / 2);
  const reasons = [...unseen, ...own].filter((r, i) => i < 3 || r.label === ATTACK_TECH);
  const oddsRange = percentRange(worst.odds, best.odds);
  return {
    odds: Math.round((oddsRange[0] + oddsRange[1]) / 2),
    oddsRange,
    reasons,
    factors: reasons.map(r => (r.change === null ? r.label : `${r.label}: ${r.helps ? '+' : ''}${r.change}`)),
    losses: {
      own: percentRange(best.attackerLoss, worst.attackerLoss),
      enemy: percentRange(worst.defenderLoss, best.defenderLoss),
    },
  };
};

/**
 * Pure. An order as `viewer` may see it: true numbers where it can see the zone, ranges where it cannot.
 * The ranges always contain the truth. This is what the interface shows before the player confirms.
 */
export const previewOperation = (state: GameState, viewer: FactionId, order: OperationOrder): OperationOutlook => {
  const zone = state.zones[order.zoneId];
  const hostile = isCombat(order.operation) || order.operation === 'nuclear_alert';
  const known = !zone || !hostile || canSee(state, viewer, order.zoneId);

  if (known) {
    const preview = checkOperation(state, viewer, order);
    const setup = preview.battle && preview.target
      ? battleSetup(state, viewer, order.operation, findUnits(state, viewer, order.unitIds), zone, preview.target, order.stance)
      : null;
    const outlook = setup && battleOutlook(setup);
    const enemyUnits = !!setup && setup.defender.units.length > 0;
    return {
      ...preview,
      known,
      reasons: setup ? estimateBattle(setup).reasons : [],
      losses: outlook && {
        own: percentRange(outlook.attackerLoss, outlook.attackerLoss),
        enemy: enemyUnits ? percentRange(outlook.defenderLoss, outlook.defenderLoss) : [0, 0],
      },
      ...(zone ? outcomeWords(state, viewer, order.operation, zone, preview.target) : { gain: '', setback: null }),
    };
  }

  // Only the owner of a hidden zone is public. Anything else would say what is in it.
  const target = zone.controller;
  const units = findUnits(state, viewer, order.unitIds);
  const words = outcomeWords(state, viewer, order.operation, zone, target);
  const unseen = isBlocked(state, zone.id) ? `Weather has closed ${zone.name}. No operation is possible there.`
    : !target || (order.target && order.target !== target)
      ? `You see no enemy in ${zone.name}. Send a patrol or intelligence first.`
      : order.operation === 'intercept'
        ? `You cannot see whom to intercept in ${zone.name}. Send a patrol or intelligence first.`
        : null;
  if (unseen || !target) {
    return {
      ok: false, reason: unseen ?? undefined, cost: operationCost(state, viewer, order.operation), odds: 0, factors: [], reasons: [],
      target, battle: false, tension: [], warnings: [], known, losses: null, ...words,
    };
  }
  const preview = checkOperation(state, viewer, { ...order, target });
  if (!isCombat(order.operation) || units.length === 0) {
    return { ...preview, odds: 0, factors: [], battle: false, known, reasons: [], losses: null, ...words };
  }
  const setup = battleSetup(state, viewer, order.operation, units, zone, target, order.stance);
  return { ...preview, battle: true, known, ...words, ...guessBattle(state, viewer, setup, order.operation) };
};

const refreshBlockades = (state: GameState): void => {
  const kept: Blockade[] = [];
  for (const blockade of state.blockades ?? []) {
    const zone = state.zones[blockade.zoneId];
    const holding = blockade.unitIds.filter(id =>
      state.militaryUnits.some(u => u.id === id && isAlive(u) && u.location === blockade.zoneId));
    if (blockade.turnsLeft > 0 && holding.length > 0 && zone.controller === blockade.target) {
      kept.push({ ...blockade, unitIds: holding });
      continue;
    }
    const involvesPlayer = [blockade.by, blockade.target].includes(state.playerFaction);
    emit(state, {
      kind: 'zone_action', actor: blockade.by, target: blockade.target, zoneId: zone.id,
      importance: involvesPlayer ? 2 : 1,
      title: `Blockade of ${zone.name} ends`,
      text: blockade.turnsLeft > 0
        ? `${nameOf(state, blockade.by)} no longer holds the blockade of ${zone.name}.`
        : `${nameOf(state, blockade.by)}'s blockade of ${zone.name} has run its course.`,
      data: { actionId: 'blockade_end' },
    });
  }
  state.blockades = kept;
};

/** Sends units to a zone and emits one `move` event per unit type and starting zone. */
const relocate = (state: GameState, actor: FactionId, units: MilitaryUnitState[], toZoneId: string): void => {
  const groups = new Map<string, MilitaryUnitState[]>();
  units.filter(u => u.location !== toZoneId).forEach(u => {
    const key = `${u.location}|${u.type}`;
    groups.set(key, [...(groups.get(key) ?? []), u]);
  });
  groups.forEach(group => {
    const [{ type, location }] = group;
    const name = UNIT_SPECS[type as UnitType].name;
    group.forEach(u => { u.location = toZoneId; });
    emit(state, {
      kind: 'move', actor, zoneId: toZoneId,
      title: `${nameOf(state, actor)} moves to ${state.zones[toZoneId].name}`,
      text: `${group.length > 1 ? `${group.length} × ${name}` : name} from ${state.zones[location].name} to ${state.zones[toZoneId].name}.`,
      data: { unitIds: group.map(u => u.id), unitType: type as UnitType, path: pathBetween(location, toZoneId) },
    });
  });
};

const markActed = (unit: MilitaryUnitState): void => {
  unit.acted = true;
  unit.entrenched = false;
  if (unit.status === 'ready') unit.status = 'deployed';
};

/** Where beaten units fall back to: a neighbouring friendly zone, else the nearest shelter there is. */
const shelterFor = (state: GameState, faction: FactionId, from: string): string | null => {
  const rank = (zoneId: string): number => {
    const owner = state.zones[zoneId].controller;
    if (isBlocked(state, zoneId)) return Infinity;
    if (owner === faction) return 0;
    if (owner === null) return 2;
    return hasTreaty(state, faction, owner) ? 1 : Infinity;
  };
  const options = zonesWithin(from, Infinity).filter(id => rank(id) < Infinity);
  const near = options.filter(id => neighborsOf(from).includes(id)).sort((a, b) => rank(a) - rank(b));
  return near[0] ?? options.filter(id => rank(id) < 2)[0] ?? options[0] ?? null;
};

const adjust = (value: number, change: number): number => Math.max(0, Math.min(100, Math.round(value + change)));

const applyTension = (state: GameState, actor: FactionId, changes: TensionChange[]): void =>
  changes.forEach(({ faction, amount }) => updateTension(state, actor, faction, amount));

const tearUpTreaty = (state: GameState, actor: FactionId, target: FactionId): void => {
  const relation = getTensionBetween(state, actor, target);
  if (!relation || relation.treaties.length === 0) return;
  relation.treaties = [];
  (state.brokenTreaties ??= []).push({ turn: state.turn, by: actor, with: target });
  if (actor === state.playerFaction && state.playerReputation) state.playerReputation.treatiesBroken++;
};

const battleText = (
  state: GameState, actor: FactionId, target: FactionId, operation: OperationType, zone: MapZone,
  success: boolean, garrisonLoss: number, opposed: boolean,
): { title: string; text: string } => {
  const a = nameOf(state, actor);
  const t = nameOf(state, target);
  const garrison = garrisonLoss > 0 ? ` The garrison lost ${garrisonLoss}.` : '';
  switch (operation) {
    case 'invasion':
      return success
        ? { title: `${a} takes ${zone.name}`, text: `${a} broke through ${t}'s defences and now holds ${zone.name}.` }
        : { title: `${t} holds ${zone.name}`, text: `${t} threw back ${a}'s invasion of ${zone.name}.${garrison}` };
    case 'strike':
      if (!opposed) return { title: `${a} strikes ${zone.name}`, text: `${a}'s strike on ${zone.name} hit nothing. Nobody was there.` };
      return success
        ? { title: `${a} strikes ${zone.name}`, text: `${a}'s strike hit ${t}'s forces hard in ${zone.name}.${garrison}` }
        : { title: `Strike on ${zone.name} fails`, text: `${t}'s defences in ${zone.name} blunted ${a}'s strike.${garrison}` };
    case 'blockade':
      return success
        ? { title: `${a} blockades ${zone.name}`, text: `${a} beat ${t}'s warships and closed the sea lanes of ${zone.name}.` }
        : { title: `${t} breaks out of ${zone.name}`, text: `${t}'s warships stopped ${a}'s blockade of ${zone.name}.` };
    default:
      return success
        ? { title: `${a} drives ${t} out of ${zone.name}`, text: `${a} intercepted ${t}'s forces in ${zone.name} and drove them off.` }
        : { title: `${t} stands firm in ${zone.name}`, text: `${t}'s forces in ${zone.name} fought off ${a}'s intercept.` };
  }
};

const reactionText = (state: GameState, operation: OperationType, target: FactionId, tension: TensionChange[]): string => {
  const partners = tension.filter(c => c.faction !== target).map(c => nameOf(state, c.faction));
  if (partners.length > 0) {
    const verb = operation === 'invasion' ? 'condemned the invasion' : 'protested';
    return `${joinNames(partners)} ${verb} and stood by ${nameOf(state, target)}.`;
  }
  return operation === 'invasion'
    ? 'The Arctic Council called an emergency session.'
    : 'The world watches with concern.';
};

const startBlockade = (
  state: GameState, actor: FactionId, target: FactionId, zone: MapZone, units: MilitaryUnitState[], announce: boolean,
): void => {
  const drain = blockadeDrain(zone);
  relocate(state, actor, units, zone.id);
  (state.blockades ??= []).push({
    id: nextId(state, 'blockade'), zoneId: zone.id, by: actor, target,
    unitIds: units.map(u => u.id), turnsLeft: BLOCKADE_TURNS, drain,
  });
  if (!announce) return;
  emit(state, {
    kind: 'zone_action', actor, target, zoneId: zone.id,
    importance: [actor, target].includes(state.playerFaction) ? 2 : 1,
    title: `${nameOf(state, actor)} blockades ${zone.name}`,
    text: `${nameOf(state, target)} loses ${drain} economy a turn for ${BLOCKADE_TURNS} turns unless the blockade is broken.`,
    data: { actionId: 'blockade' },
  });
};

const performBattle = (
  state: GameState, actor: FactionId, order: OperationOrder,
  units: MilitaryUnitState[], zone: MapZone, target: FactionId, preview: OperationPreview,
  shown?: [number, number],
): void => {
  const { operation } = order;
  const previousOwner = zone.controller;
  const fromZoneId = units[0].location;
  const setup = battleSetup(state, actor, operation, units, zone, target, order.stance);
  const attackerUnits = units.map(u => u.type as UnitType);
  const defenderUnits = setup.defender.units.map(u => u.type as UnitType);
  const result = fightBattle(state, setup);
  const captured = result.success && operation === 'invasion';

  const damage = new Map<string, number>();
  result.damage.forEach(({ unit, amount }) => {
    setStrength(unit, unit.strength - amount);
    damage.set(unit.id, amount);
  });
  const settle = (unit: MilitaryUnitState, won: boolean): void => {
    if (!isAlive(unit)) return;
    unit.experience = adjust(unit.experience, won ? 6 : 3);
    unit.morale = adjust(unit.morale, won ? 5 : -10);
    unit.stealthed = false;
  };
  const { moraleCost } = STANCES[order.stance ?? 'standard'];
  units.forEach(u => {
    settle(u, result.success);
    if (moraleCost > 0 && isAlive(u)) u.morale = adjust(u.morale, -moraleCost);
  });
  setup.defender.units.forEach(u => settle(u, !result.success));

  if (result.garrisonLoss > 0) zone.militaryPresence[target] = garrisonOf(zone, target) - result.garrisonLoss;

  if (operation === 'strike' && zone.controller === target)
    wearReserves(state, zone.id, result.success ? RESERVES_LOST.strikeHit : RESERVES_LOST.strikeMissed);
  if (operation === 'invasion') wearReserves(state, zone.id, captured ? RESERVES.great : RESERVES_LOST.invasionBeaten);

  tearUpTreaty(state, actor, target);
  if (captured) {
    setZoneController(state, zone.id, actor);
    zone.militaryPresence[target] = 0;
    zone.militaryPresence[actor] = GARRISON_AFTER_CAPTURE;
  }

  // Beaten defenders leave the zone.
  if (captured || (result.success && operation === 'intercept')) {
    setup.defender.units.filter(isAlive).forEach(unit => {
      const immobile = unitSpec(unit).mobility === 0;
      if (immobile && !captured) return;
      const shelter = immobile ? null : shelterFor(state, target, zone.id);
      if (shelter) {
        unit.location = shelter;
        unit.entrenched = false;
      } else {
        damage.set(unit.id, (damage.get(unit.id) ?? 0) + unit.strength);
        setStrength(unit, 0);
      }
    });
  }

  const losses: BattleLoss[] = [...units, ...setup.defender.units]
    .filter(u => (damage.get(u.id) ?? 0) > 0)
    .map(u => ({
      unitId: u.id, unitType: u.type as UnitType, owner: u.owner,
      damage: damage.get(u.id)!, destroyed: !isAlive(u),
    }));

  const words = battleText(state, actor, target, operation, zone, result.success, captured ? 0 : result.garrisonLoss,
    setup.defender.units.length > 0 || (setup.defender.garrison ?? 0) > 0);
  const report: BattleReport = {
    attacker: actor, defender: target, operation, zoneId: zone.id,
    success: result.success, captured, odds: preview.odds,
    attackerUnits, defenderUnits, losses,
    surprise: result.surprise,
    description: words.text,
    worldReaction: reactionText(state, operation, target, preview.tension),
    tensionChange: preview.tension.find(c => c.faction === target)?.amount ?? 0,
    legitimacyCost: preview.cost.legitimacy ?? 0,
    stance: order.stance ?? 'standard',
    garrisonLoss: result.garrisonLoss,
    ...(shown ? { oddsRange: shown } : {}),
  };
  const involvesPlayer = actor === state.playerFaction || target === state.playerFaction;
  const importance: Importance = involvesPlayer ? 3 : captured ? 1 : 2;
  emit(state, {
    kind: 'battle', actor, target, zoneId: zone.id, importance, title: words.title, text: words.text, data: report,
  });

  const survivors = units.filter(isAlive);
  if (captured) {
    survivors.filter(u => unitSpec(u).mobility > 0).forEach(u => { u.location = zone.id; });
    emit(state, {
      kind: 'capture', actor, target, zoneId: zone.id, importance: 2,
      title: `${nameOf(state, actor)} captures ${zone.name}`,
      text: `${zone.name} passes from ${nameOf(state, target)} to ${nameOf(state, actor)}.`,
      data: { previousOwner, fromZoneId },
    });
  } else if (result.success && operation === 'blockade') {
    startBlockade(state, actor, target, zone, survivors, false);
  }

  const playerWon = (actor === state.playerFaction && result.success)
    || (target === state.playerFaction && !result.success);
  if (playerWon) unlockAchievement(state, 'first_blood');
};

/** Mutates. Assumes checkOperation passed. */
export const performOperation = (state: GameState, actor: FactionId, order: OperationOrder): void => {
  const preview = checkOperation(state, actor, order);
  const { operation } = order;
  const { target } = preview;
  const zone = state.zones[order.zoneId];
  const units = findUnits(state, actor, order.unitIds);

  // The report tells the player both what was promised and what was true.
  const shown = actor === state.playerFaction ? previewOperation(state, actor, order).oddsRange : undefined;

  pay(state, actor, preview.cost);
  units.forEach(markActed);
  applyTension(state, actor, preview.tension);

  if (target && isCombat(operation)) {
    if (preview.battle) {
      performBattle(state, actor, order, units, zone, target, preview, shown);
    } else {
      tearUpTreaty(state, actor, target);
      startBlockade(state, actor, target, zone, units, true);
    }
  } else if (operation === 'patrol') {
    performPatrol(state, actor, units, zone, target);
  } else if (operation === 'defense') {
    relocate(state, actor, units, zone.id);
    units.forEach(u => { u.entrenched = true; });
    emit(state, {
      kind: 'zone_action', actor, zoneId: zone.id,
      title: `${nameOf(state, actor)} digs in at ${zone.name}`,
      text: `${units.length === 1 ? 'One unit defends' : `${units.length} units defend`} 30% better in ${zone.name} until they act.`,
      data: { actionId: 'defense' },
    });
  } else if (operation === 'evacuation') {
    relocate(state, actor, units, zone.id);
    units.forEach(u => setStrength(u, u.strength + WITHDRAWAL_REPAIR));
    emit(state, {
      kind: 'zone_action', actor, zoneId: zone.id,
      title: `${nameOf(state, actor)} withdraws to ${zone.name}`,
      text: `${units.length === 1 ? 'One unit' : `${units.length} units`} came home and regained up to ${WITHDRAWAL_REPAIR} strength.`,
      data: { actionId: 'evacuation' },
    });
  } else if (operation === 'nuclear_alert' && target) {
    performNuclearAlert(state, actor, target, zone);
  }
  refreshBlockades(state);
};

const performPatrol = (
  state: GameState, actor: FactionId, units: MilitaryUnitState[], zone: MapZone, target: FactionId | null,
): void => {
  relocate(state, actor, units, zone.id);
  units.forEach(u => { u.experience = adjust(u.experience, 8); });
  const found = unitsAt(state, zone.id).filter(u => u.owner !== actor && u.stealthed);
  found.forEach(u => { u.stealthed = false; });
  const exposed = found.length > 0
    ? ` It exposed ${found.length === 1 ? 'a foreign submarine' : `${found.length} foreign submarines`}.`
    : '';
  emit(state, {
    kind: 'zone_action', actor, zoneId: zone.id, target: target ?? undefined,
    importance: target === state.playerFaction ? 2 : 1,
    title: `${nameOf(state, actor)} patrols ${zone.name}`,
    text: `The crews gained 8 experience.${exposed}`,
    data: { actionId: 'patrol' },
  });
};

const performNuclearAlert = (state: GameState, actor: FactionId, target: FactionId, zone: MapZone): void => {
  tearUpTreaty(state, actor, target);
  const from = state.nuclearReadiness;
  const to = NUCLEAR_LEVELS[Math.min(NUCLEAR_LEVELS.length - 1, NUCLEAR_LEVELS.indexOf(from) + 1)];
  state.nuclearReadiness = to;
  const res = state.factions[target].resources;
  res.influencePoints = Math.max(0, res.influencePoints - 20);
  (state.blockades ?? []).filter(b => b.by === target && b.target === actor).forEach(b => { b.turnsLeft = 0; });
  emit(state, {
    kind: 'nuclear', actor, target, zoneId: zone.id, importance: 3,
    title: `${nameOf(state, actor)} goes to nuclear alert`,
    text: `${nameOf(state, target)} loses 20 influence and lifts its blockades against ${nameOf(state, actor)}.`,
    data: { from, to, cause: `${nameOf(state, actor)} raised its nuclear readiness against ${nameOf(state, target)}.` },
  });
};

// ---------------------------------------------------------------- build and move

/** What a new unit costs this power in economy: the usual price, match rules, its technologies and its weakness. */
export const buildPrice = (state: GameState, faction: FactionId, unitType: UnitType, tech: TechBonuses = techBonuses(state, faction)): number =>
  Math.round(unitPrice(state, UNIT_SPECS[unitType].costEO) * (1 - tech.unitDiscount / 100) * unitPriceFactor(faction));

export const checkBuild = (state: GameState, actor: FactionId, unitType: UnitType, zoneId: string): CommandPreview => {
  const spec = UNIT_SPECS[unitType];
  const cost = repeatPrice(state, actor, 'build_unit', { ap: RULES.buildAp, eo: buildPrice(state, actor, unitType), ip: spec.costIP });
  const zone = state.zones[zoneId];
  let reason: string | undefined;
  if (!zone) reason = 'Unknown zone.';
  else if (zone.controller !== actor) reason = `Units can only be built in your own zones. ${zone.name} is not yours.`;
  else if (blockadeAt(state, zoneId)) reason = `${zone.name} is blockaded. Break the blockade first.`;
  else reason = canRepeat(state, actor, 'build_unit', cost).reason;
  return { ok: !reason, reason, cost };
};

/** Mutates. The new unit can act from the next turn. */
export const performBuild = (state: GameState, actor: FactionId, unitType: UnitType, zoneId: string): void => {
  const { cost } = checkBuild(state, actor, unitType, zoneId);
  pay(state, actor, cost);
  const unit: MilitaryUnitState = {
    // Not `_unit_`: starting forces are numbered from 0 with that name, and two units must never share an id.
    id: nextId(state, `${actor}_built`),
    type: unitType, owner: actor, location: zoneId,
    strength: 100, experience: 10, morale: 80,
    status: 'deployed', acted: true,
    stealthed: unitType === 'submarine',
  };
  // One key for each unit: any number may be built in a turn, but the bill grows.
  const key = onceKey(actor, 'build_unit', unit.id);
  markUsed(state, key);
  keepBill(state, key, cost);
  const reach = extraReach(state, actor);
  if (reach > 0 && ridesAlong(unit)) unit.extraReach = reach;
  state.militaryUnits.push(unit);
  const { name } = UNIT_SPECS[unitType];
  emit(state, {
    kind: 'build', actor, zoneId,
    title: `${nameOf(state, actor)} builds ${name}`,
    text: `${name} deployed in ${state.zones[zoneId].name} for ${cost.eo} economy and ${cost.ip} influence. It can act next turn.`,
    data: { unitId: unit.id, unitType },
  });
};

/** Why units may not stand in this zone, or null when they may. */
const entryProblem = (state: GameState, actor: FactionId, zoneId: string): string | null => {
  const zone = state.zones[zoneId];
  if (!zone) return 'Unknown zone.';
  if (isBlocked(state, zoneId)) return `Weather has closed ${zone.name}.`;
  if (zone.controller && !isFriendlyZone(state, actor, zoneId)) {
    return `${zone.name} belongs to ${nameOf(state, zone.controller)}. Patrol, blockade or invade it instead.`;
  }
  return null;
};

export const checkMove = (state: GameState, actor: FactionId, unitIds: string[], toZoneId: string): CommandPreview => {
  const cost: ActionCost = { ap: movePrice(state, RULES.moveAp) };
  const units = findUnits(state, actor, unitIds);
  const problem = (): string | undefined => {
    if (units.length === 0) return 'Choose at least one unit.';
    if (units.length !== new Set(unitIds).size) return 'One of the chosen units is not available.';
    const entry = entryProblem(state, actor, toZoneId);
    if (entry) return entry;
    for (const unit of units) {
      const spec = unitSpec(unit);
      const steps = zoneDistance(unit.location, toZoneId);
      if (unit.acted) return `${spec.name} has already acted this turn.`;
      if (steps === 0) return `${spec.name} is already in ${state.zones[toZoneId].name}.`;
      if (spec.mobility === 0) return `${spec.name} cannot move.`;
      if (steps > rangeFor(unit)) return `${spec.name} is ${steps} zones away and moves ${rangeFor(unit)}.`;
      const frozen = iceProblem(state, unit, toZoneId);
      if (frozen) return frozen;
    }
    return canPay(state, actor, cost).reason;
  };
  const reason = problem();
  return { ok: !reason, reason, cost };
};

/** Mutates. Assumes checkMove passed. One action point moves the whole group. */
export const performMove = (state: GameState, actor: FactionId, unitIds: string[], toZoneId: string): void => {
  const units = findUnits(state, actor, unitIds);
  pay(state, actor, { ap: movePrice(state, RULES.moveAp) });
  units.forEach(markActed);
  relocate(state, actor, units, toZoneId);
  refreshBlockades(state);
};

// ---------------------------------------------------------------- once per turn

/** Mutates. Recovery, repair, garrisons, and blockade losses and expiry. */
export const tickMilitary = (state: GameState): void => {
  refreshBlockades(state);
  for (const blockade of state.blockades ?? []) {
    const res = state.factions[blockade.target].resources;
    const lost = Math.min(Math.max(0, res.economicOutput), blockade.drain);
    res.economicOutput = Math.max(0, res.economicOutput - lost);
    blockade.turnsLeft--;
    emit(state, {
      kind: 'income', actor: blockade.target, target: blockade.by, zoneId: blockade.zoneId,
      importance: blockade.target === state.playerFaction ? 2 : 1,
      title: `Blockade bites in ${state.zones[blockade.zoneId].name}`,
      text: `${nameOf(state, blockade.by)}'s blockade cost ${nameOf(state, blockade.target)} ${Math.round(lost)} economy.`,
      data: { delta: { economicOutput: -lost } },
    });
  }
  refreshBlockades(state);

  for (const unit of state.militaryUnits) {
    if (!isAlive(unit)) continue;
    // The turn is over: a carrier group stays out only if it lasts into the next one.
    if (unit.extraReach && (state.signatureUse?.[unit.owner]?.until ?? 0) <= state.turn) delete unit.extraReach;
    if (!unit.acted) {
      const gain = isFriendlyZone(state, unit.owner, unit.location) ? RECOVERY_HOME : RECOVERY_AWAY;
      setStrength(unit, unit.strength + gain);
      if (unit.morale < 80) unit.morale = Math.min(80, Math.round(unit.morale + 4));
      if (unit.type === 'submarine') unit.stealthed = true;
    } else {
      setStrength(unit, unit.strength);
    }
    unit.acted = false;
    if (unit.status === 'deployed') unit.status = 'ready';
  }

  for (const zone of Object.values(state.zones)) {
    if (!zone.controller || blockadeAt(state, zone.id)) continue;
    const garrison = garrisonOf(zone);
    if (garrison < garrisonGoal(state, zone.controller)) zone.militaryPresence[zone.controller] = garrison + 1;
    const home = state.homeReserves?.[zone.id] === undefined ? null : homeDefence(state, zone.id);
    if (home && home.reserves < home.full)
      state.homeReserves = { ...state.homeReserves, [zone.id]: Math.min(home.full, home.reserves + RESERVES_BACK) };
  }
};

// ---------------------------------------------------------------- planning help, shared by the planner and the rivals

/** Picks units until `rate` calls the odds good enough. */
const pickForce = (
  state: GameState, actor: FactionId, operation: OperationType, zoneId: string,
  goodOdds: number, rate: ((units: MilitaryUnitState[]) => number) | null,
): string[] => {
  const spec = OPERATION_SPECS[operation];
  const zone = state.zones[zoneId];
  const pool = eligibleUnits(state, actor, operation, zoneId);
  if (!zone || pool.length === 0) return [];
  if (operation === 'evacuation') {
    return pool
      .filter(u => u.location !== zoneId && (u.status === 'damaged' || state.zones[u.location].controller !== actor))
      .map(u => u.id);
  }
  const power = (u: MilitaryUnitState): number =>
    unitSpec(u).attack * (u.strength / 100) - (isCombat(operation) ? 0 : zoneDistance(u.location, zoneId) * 20);
  const sorted = [...pool].sort((a, b) => power(b) - power(a) || a.id.localeCompare(b.id));
  const first = sorted.find(u => spec.requiredUnits.includes(u.type as UnitType));
  if (!first) return [];
  const chosen = [first];
  const enough = (): boolean => chosen.length >= spec.minUnits && (!rate || rate(chosen) >= goodOdds);
  for (const unit of sorted) {
    if (enough()) break;
    if (unit !== first) chosen.push(unit);
  }
  return chosen.map(u => u.id);
};

/**
 * A sensible force for an order: the needed unit types first, then the strongest units,
 * stopping once the odds are comfortable so the rest stay free for something else. Uses the true values.
 */
export const suggestForce = (
  state: GameState, actor: FactionId, operation: OperationType, zoneId: string, target?: FactionId, goodOdds = 80,
): string[] => {
  const zone = state.zones[zoneId];
  const foe = target ?? defaultTarget(state, actor, operation, zoneId);
  return pickForce(state, actor, operation, zoneId, goodOdds, zone && foe && isCombat(operation)
    ? units => battleOdds(battleSetup(state, actor, operation, units, zone, foe))
    : null);
};

/** The same, but from what the viewer knows: the size of the force must not say how strong a hidden enemy is. */
const suggestKnownForce = (
  state: GameState, viewer: FactionId, operation: OperationType, zoneId: string, target?: FactionId,
): string[] => {
  if (!isCombat(operation) || canSee(state, viewer, zoneId)) return suggestForce(state, viewer, operation, zoneId, target);
  const zone = state.zones[zoneId];
  const owner = zone.controller;
  if (!owner || owner === viewer || operation === 'intercept') return [];
  return pickForce(state, viewer, operation, zoneId, 75, units => {
    const setup = battleSetup(state, viewer, operation, units, zone, owner);
    const [weakest, strongest] = estimateResistance(state, viewer, setup, operation);
    return battleOutlook(setup, (weakest + strongest) / 2).odds;
  });
};

export interface OperationOption {
  order: OperationOrder;
  preview: OperationOutlook;
}

/** Every operation against or in a zone with a suggested force, legal ones first. Shows only what the viewer knows. */
export const optionsFor = (
  state: GameState, viewer: FactionId, zoneId: string, target?: FactionId,
): OperationOption[] => {
  const options = (Object.keys(OPERATION_SPECS) as OperationType[]).map(operation => {
    const aimed = isCombat(operation) || operation === 'nuclear_alert' ? target : undefined;
    const order: OperationOrder = {
      operation, zoneId, unitIds: suggestKnownForce(state, viewer, operation, zoneId, aimed),
      ...(aimed ? { target: aimed } : {}),
    };
    return { order, preview: previewOperation(state, viewer, order) };
  });
  return [...options.filter(o => o.preview.ok), ...options.filter(o => !o.preview.ok)];
};

/** Zones where this power knows it could fight right now. For marking targets on the map. */
export const legalTargetZones = (state: GameState, viewer: FactionId): string[] =>
  Object.keys(state.zones).filter(zoneId => {
    if (knownTargets(state, viewer, zoneId).length === 0) return false;
    const visible = canSee(state, viewer, zoneId);
    return (['invasion', 'strike', 'intercept', 'blockade'] as const).some(operation => {
      if (operation === 'intercept' && !visible) return false;
      const unitIds = suggestKnownForce(state, viewer, operation, zoneId);
      return checkOperation(state, viewer, { operation, zoneId, unitIds }).ok;
    });
  });

/** Zones all these units may move to this turn. */
export const moveTargets = (state: GameState, actor: FactionId, unitIds: string[]): string[] =>
  unitIds.length === 0
    ? []
    : Object.keys(state.zones).filter(zoneId => checkMove(state, actor, unitIds, zoneId).ok);
