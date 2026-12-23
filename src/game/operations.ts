// What a faction may do with its forces, and what happens when it does.
// Every function takes the acting faction, so the player and the rivals share one set of rules.
import type { FactionId, GameState, MapZone, MilitaryUnitState, NuclearReadinessLevel } from '../types/game';
import { neighborsOf, pathBetween, zoneDistance, zonesWithin } from './adjacency';
import { emit } from './events';
import type { BattleLoss, BattleReport, Importance } from './events';
import {
  OPERATION_SPECS, UNIT_SPECS, estimateBattle, fightBattle, garrisonOf, isAlive, setStrength, unitSpec,
} from './military';
import type { BattleSetup, OperationType, UnitType } from './military';
import { nextId } from './rng';
import { RULES, canPay, isBlocked, pay } from './rules';
import type { ActionCost } from './rules';
import type { CommandPreview } from './session';
import { getTensionBetween, setZoneController, updateTension } from './state';
import { unlockAchievement } from './turns';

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
  }
}

export interface OperationOrder {
  operation: OperationType;
  unitIds: string[];
  zoneId: string;
  target?: FactionId;
}

export interface TensionChange {
  faction: FactionId;
  amount: number;
}

export interface OperationPreview extends CommandPreview {
  /** Attacker's win chance, 0-100. 100 when nobody can resist. */
  odds: number;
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

export const BLOCKADE_TURNS = 2;
/** Garrison a zone grows back to by itself, one point a turn. */
export const GARRISON_BASE = 10;
const GARRISON_AFTER_CAPTURE = 4;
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
export const rangeFor = (unit: { type: string }, operation?: OperationType): number => {
  const spec = unitSpec(unit);
  if (operation === 'nuclear_alert' || operation === 'evacuation') return Infinity;
  if (spec.strikeRange !== undefined && (operation === 'strike' || operation === 'invasion')) return spec.strikeRange;
  return spec.mobility;
};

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
  return null;
};

export const eligibleUnits = (
  state: GameState, actor: FactionId, operation: OperationType, zoneId: string,
): MilitaryUnitState[] => unitsOf(state, actor).filter(u => unitProblem(state, operation, u, zoneId) === null);

// ---------------------------------------------------------------- operations

const operationCost = (operation: OperationType): ActionCost => {
  const { legitimacyCost } = OPERATION_SPECS[operation];
  return {
    ap: operation === 'invasion' ? RULES.invasionAp : RULES.operationAp,
    ...(legitimacyCost > 0 ? { legitimacy: legitimacyCost } : {}),
  };
};

const battleSetup = (
  state: GameState, actor: FactionId, operation: OperationType,
  units: MilitaryUnitState[], zone: MapZone, target: FactionId,
): BattleSetup => {
  const defenders = unitsAt(state, zone.id, target);
  const holdsGround = zone.controller === target && (operation === 'invasion' || operation === 'strike');
  return {
    attacker: { units, readiness: state.factions[actor].resources.militaryReadiness },
    defender: {
      // Only warships can contest a blockade at sea.
      units: operation === 'blockade' ? defenders.filter(u => unitSpec(u).naval) : defenders,
      readiness: state.factions[target].resources.militaryReadiness,
      garrison: holdsGround ? garrisonOf(zone, target) : 0,
    },
    zone,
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
    { faction: target, amount: spec.tensionCost },
    ...partners.map(faction => ({ faction, amount: spec.partnerTension })),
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
      return units.length === 0 && (owner !== target || garrisonOf(zone) === 0)
        ? `There is nothing left to hit in ${zone.name}.`
        : null;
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

/** Pure. What an order costs, how likely it is to work and whether it is allowed. */
export const checkOperation = (state: GameState, actor: FactionId, order: OperationOrder): OperationPreview => {
  const zone = state.zones[order.zoneId];
  const cost = operationCost(order.operation);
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
    const setup = battleSetup(state, actor, operation, units, zone, target);
    battle = operation !== 'blockade' || setup.defender.units.length > 0;
    if (battle) ({ odds, factors } = estimateBattle(setup));
    else factors = ['No warships here to resist', `Costs ${nameOf(state, target)} ${blockadeDrain(zone)} economy a turn`];
  }

  const warnings: string[] = [];
  if (target && !wrongTarget && (isCombat(operation) || operation === 'nuclear_alert') && hasTreaty(state, actor, target)) {
    warnings.push(`This tears up your treaty with ${nameOf(state, target)}: ${treatiesBetween(state, actor, target).join(', ')}.`);
  }
  if (operation === 'evacuation' && zone.controller !== actor) warnings.push(`${zone.name} belongs to a treaty partner.`);

  const reason = wrongTarget ?? forceProblem(state, actor, order, units, zone) ?? canPay(state, actor, cost).reason;
  return {
    ok: !reason,
    reason: reason ?? undefined,
    cost, odds, factors, target, battle, warnings,
    tension: wrongTarget ? [] : tensionFor(state, actor, operation, units, zone.id, target),
  };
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
  if (actor === state.playerFaction && state.playerReputation) state.playerReputation.treatiesBroken++;
};

const battleText = (
  state: GameState, actor: FactionId, target: FactionId, operation: OperationType, zone: MapZone,
  success: boolean, garrisonLoss: number,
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
): void => {
  const { operation } = order;
  const previousOwner = zone.controller;
  const fromZoneId = units[0].location;
  const setup = battleSetup(state, actor, operation, units, zone, target);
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
  units.forEach(u => settle(u, result.success));
  setup.defender.units.forEach(u => settle(u, !result.success));

  if (result.garrisonLoss > 0) zone.militaryPresence[target] = garrisonOf(zone, target) - result.garrisonLoss;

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

  const words = battleText(state, actor, target, operation, zone, result.success, captured ? 0 : result.garrisonLoss);
  const report: BattleReport = {
    attacker: actor, defender: target, operation, zoneId: zone.id,
    success: result.success, captured, odds: preview.odds,
    attackerUnits, defenderUnits, losses,
    surprise: result.surprise,
    description: words.text,
    worldReaction: reactionText(state, operation, target, preview.tension),
    tensionChange: preview.tension.find(c => c.faction === target)?.amount ?? 0,
    legitimacyCost: preview.cost.legitimacy ?? 0,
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

  pay(state, actor, preview.cost);
  units.forEach(markActed);
  applyTension(state, actor, preview.tension);

  if (target && isCombat(operation)) {
    if (preview.battle) {
      performBattle(state, actor, order, units, zone, target, preview);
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

export const checkBuild = (state: GameState, actor: FactionId, unitType: UnitType, zoneId: string): CommandPreview => {
  const spec = UNIT_SPECS[unitType];
  const cost: ActionCost = { ap: RULES.buildAp, eo: spec.costEO, ip: spec.costIP };
  const zone = state.zones[zoneId];
  let reason: string | undefined;
  if (!zone) reason = 'Unknown zone.';
  else if (zone.controller !== actor) reason = `Units can only be built in your own zones. ${zone.name} is not yours.`;
  else if (blockadeAt(state, zoneId)) reason = `${zone.name} is blockaded. Break the blockade first.`;
  else reason = canPay(state, actor, cost).reason;
  return { ok: !reason, reason, cost };
};

/** Mutates. The new unit can act from the next turn. */
export const performBuild = (state: GameState, actor: FactionId, unitType: UnitType, zoneId: string): void => {
  const { cost } = checkBuild(state, actor, unitType, zoneId);
  pay(state, actor, cost);
  const unit: MilitaryUnitState = {
    id: nextId(state, `${actor}_unit`),
    type: unitType, owner: actor, location: zoneId,
    strength: 100, experience: 10, morale: 80,
    status: 'deployed', acted: true,
    stealthed: unitType === 'submarine',
  };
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
  const cost: ActionCost = { ap: RULES.moveAp };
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
      if (steps > spec.mobility) return `${spec.name} is ${steps} zones away and moves ${spec.mobility}.`;
    }
    return canPay(state, actor, cost).reason;
  };
  const reason = problem();
  return { ok: !reason, reason, cost };
};

/** Mutates. Assumes checkMove passed. One action point moves the whole group. */
export const performMove = (state: GameState, actor: FactionId, unitIds: string[], toZoneId: string): void => {
  const units = findUnits(state, actor, unitIds);
  pay(state, actor, { ap: RULES.moveAp });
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
    if (garrison < GARRISON_BASE) zone.militaryPresence[zone.controller] = garrison + 1;
  }
};

// ---------------------------------------------------------------- planning help, shared by the planner and the rivals

/**
 * A sensible force for an order: the needed unit types first, then the strongest units,
 * stopping once the odds are comfortable so the rest stay free for something else.
 */
export const suggestForce = (
  state: GameState, actor: FactionId, operation: OperationType, zoneId: string, target?: FactionId, goodOdds = 80,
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
  const foe = target ?? defaultTarget(state, actor, operation, zoneId);
  const chosen = [first];
  const enough = (): boolean => {
    if (chosen.length < spec.minUnits) return false;
    if (!foe || !isCombat(operation)) return true;
    return estimateBattle(battleSetup(state, actor, operation, chosen, zone, foe)).odds >= goodOdds;
  };
  for (const unit of sorted) {
    if (enough()) break;
    if (unit !== first) chosen.push(unit);
  }
  return chosen.map(u => u.id);
};

export interface OperationOption {
  order: OperationOrder;
  preview: OperationPreview;
}

/** Every operation against or in a zone with a suggested force, legal ones first. */
export const optionsFor = (
  state: GameState, actor: FactionId, zoneId: string, target?: FactionId,
): OperationOption[] => {
  const options = (Object.keys(OPERATION_SPECS) as OperationType[]).map(operation => {
    const aimed = isCombat(operation) || operation === 'nuclear_alert' ? target : undefined;
    const order: OperationOrder = {
      operation, zoneId, unitIds: suggestForce(state, actor, operation, zoneId, aimed),
      ...(aimed ? { target: aimed } : {}),
    };
    return { order, preview: checkOperation(state, actor, order) };
  });
  return [...options.filter(o => o.preview.ok), ...options.filter(o => !o.preview.ok)];
};

/** Zones where this faction could fight right now. For marking targets on the map. */
export const legalTargetZones = (state: GameState, actor: FactionId): string[] =>
  Object.keys(state.zones).filter(zoneId =>
    (['invasion', 'strike', 'intercept', 'blockade'] as const).some(operation => {
      if (targetsIn(state, actor, zoneId).length === 0) return false;
      const unitIds = suggestForce(state, actor, operation, zoneId);
      return checkOperation(state, actor, { operation, zoneId, unitIds }).ok;
    }));

/** Zones all these units may move to this turn. */
export const moveTargets = (state: GameState, actor: FactionId, unitIds: string[]): string[] =>
  unitIds.length === 0
    ? []
    : Object.keys(state.zones).filter(zoneId => checkMove(state, actor, unitIds, zoneId).ok);
