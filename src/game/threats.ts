// Announced attacks, hostile forces in reach, and the zones open to a claim.
import type { FactionId, GameState, TensionLevel } from '../types/game';
import { zoneDistance } from './adjacency';
import { tensionHeat, tensionStep } from './drama';
import { emit } from './events';
import { OPERATION_SPECS, isAlive } from './military';
import type { UnitType } from './military';
import { hasTreaty, rangeFor } from './operations';
import { RULES } from './rules';
import { getTensionBetween, updateTension } from './state';
import { canSee } from './visibility';
import { claimProblem } from './zoneActions';

/** A rival's decision to invade a zone the player holds. Announced on the turn before `turn`. */
export interface AttackPlan {
  by: FactionId;
  zoneId: string;
  /** The turn whose end brings the attack. */
  turn: number;
  /** The attack is dropped when tension (see tensionHeat) has fallen to this by then. Set when the player's turn begins. */
  calmBelow: number;
  /** Set when the rival thought better of it. Kept for a while so that it does not announce the same thing again. */
  calledOff?: boolean;
}

declare module '../types/game' {
  interface GameState {
    attackPlans?: AttackPlan[];
  }
}

export type ThreatLevel = 'watch' | 'danger';

export interface Threat {
  zoneId: string;
  by: FactionId;
  /** 'danger': an attack has been announced for the coming turn. 'watch': hostile forces are in reach. */
  level: ThreatLevel;
  /** One plain sentence, e.g. "China is massing next to Beaufort Sea." */
  reason: string;
}

const nameOf = (state: GameState, faction: FactionId): string => state.factions[faction].shortName;

/** How far relations must cool, beyond what a quiet turn does by itself, for a rival to stand down. */
const CALM_ENOUGH = 8;
const NEVER = -1000;
/** A rival leaves a zone alone for this many turns after calling an attack off. */
const QUIET_TURNS = 2;

export const heatBetween = (state: GameState, a: FactionId, b: FactionId): number => {
  const relation = getTensionBetween(state, a, b);
  return relation ? tensionHeat(relation.tensionLevel, relation.tensionValue) : 0;
};

export const activePlans = (state: GameState): AttackPlan[] =>
  (state.attackPlans ?? []).filter(p => !p.calledOff && p.turn >= state.turn);

export const planOf = (state: GameState, by: FactionId): AttackPlan | undefined =>
  activePlans(state).find(p => p.by === by);

/** False while someone already threatens the zone, or this rival has just backed away from it. */
export const mayPlan = (state: GameState, by: FactionId, zoneId: string): boolean =>
  state.turn < RULES.maxTurns && !planOf(state, by) && !(state.attackPlans ?? []).some(p =>
    p.zoneId === zoneId && (p.calledOff ? p.by === by && state.turn - p.turn < QUIET_TURNS : p.turn >= state.turn));

/** Stores the plan and warns the player, who has the whole next turn to answer. */
export const announceAttack = (state: GameState, by: FactionId, zoneId: string): void => {
  const player = state.playerFaction;
  state.attackPlans = [
    ...(state.attackPlans ?? []).filter(p => state.turn - p.turn < QUIET_TURNS),
    { by, zoneId, turn: state.turn + 1, calmBelow: NEVER },
  ];
  const zone = state.zones[zoneId].name;
  emit(state, {
    kind: 'threat', actor: by, target: player, zoneId, importance: 2,
    title: `${nameOf(state, by)} is massing next to ${zone}`,
    text: `It may attack at the end of the coming turn. Fortify ${zone}, move units in, calm relations or strike first. `
      + `Tension with ${nameOf(state, by)} rises by ${tensionStep(RULES.threats.tension)}.`,
    data: { by, zoneId },
  });
  updateTension(state, by, player, RULES.threats.tension);
};

/** Notes how tense things are as the player's turn begins, so that only what happens from then on can calm a rival down. */
export const measurePlans = (state: GameState): void => {
  (state.attackPlans ?? []).filter(p => !p.calledOff && p.turn > state.turn).forEach(p => {
    p.calmBelow = heatBetween(state, p.by, state.playerFaction) - CALM_ENOUGH;
  });
};

export const callOff = (state: GameState, plan: AttackPlan, why: string): void => {
  plan.calledOff = true;
  const zone = state.zones[plan.zoneId].name;
  emit(state, {
    kind: 'world', actor: plan.by, target: state.playerFaction, zoneId: plan.zoneId, importance: 2,
    title: `${nameOf(state, plan.by)} pulls back from ${zone}`,
    text: why,
    data: { eventId: 'attack_called_off' },
  });
};

/** An attack announced on a zone that has just voted to leave the player has lost its aim. Called by resolveTurn after the votes. */
export const dropLostPlans = (state: GameState): void => {
  activePlans(state).filter(p => state.zones[p.zoneId].controller !== state.playerFaction).forEach(plan => {
    const zone = state.zones[plan.zoneId];
    callOff(state, plan, plan.by === zone.controller ? `${zone.name} is in its hands without a fight.`
      : `${zone.name} is no longer yours, so there is nothing left to attack you for.`);
  });
};

const HOSTILE: readonly TensionLevel[] = ['confrontation', 'crisis', 'conflict'];

/**
 * At most one per zone the faction holds, most urgent first.
 * 'watch' counts only ground forces and the like, in the open, in a zone the faction can see into.
 */
export const threatsTo = (state: GameState, faction: FactionId): Threat[] => {
  const held = Object.values(state.zones).filter(z => z.controller === faction);
  const plans = faction === state.playerFaction ? activePlans(state) : [];
  const enemies = (Object.keys(state.factions) as FactionId[]).filter(f => {
    const relation = f === faction ? undefined : getTensionBetween(state, faction, f);
    return !!relation && HOSTILE.includes(relation.tensionLevel) && !hasTreaty(state, faction, f);
  });
  const visible = state.militaryUnits.filter(u =>
    isAlive(u) && u.status !== 'damaged' && !u.stealthed && enemies.includes(u.owner)
    && OPERATION_SPECS.invasion.allowedUnits.includes(u.type as UnitType) && canSee(state, faction, u.location));

  const rows = held.flatMap((zone): (Threat & { weight: number })[] => {
    const plan = plans.find(p => p.zoneId === zone.id);
    if (plan) {
      return [{
        zoneId: zone.id, by: plan.by, level: 'danger', weight: 1000 - plan.turn,
        reason: `${nameOf(state, plan.by)} is massing next to ${zone.name}.`,
      }];
    }
    const best = enemies.map(by => {
      const near = visible.filter(u => u.owner === by && zoneDistance(u.location, zone.id) <= rangeFor(u, 'invasion'));
      const able = near.length >= OPERATION_SPECS.invasion.minUnits && near.some(u => OPERATION_SPECS.invasion.requiredUnits.includes(u.type as UnitType));
      return { by, count: able ? near.length : 0, heat: heatBetween(state, faction, by) };
    }).filter(e => e.count > 0).sort((a, b) => b.heat + b.count * 10 - a.heat - a.count * 10)[0];
    return best ? [{
      zoneId: zone.id, by: best.by, level: 'watch', weight: best.heat + best.count * 10,
      reason: `${nameOf(state, best.by)} has ${best.count === 1 ? 'a force' : `${best.count} forces`} within reach of ${zone.name}.`,
    }] : [];
  });
  return rows.sort((a, b) => b.weight - a.weight || a.zoneId.localeCompare(b.zoneId))
    .map(({ zoneId, by, level, reason }) => ({ zoneId, by, level, reason }));
};

/** Zones the faction may legally claim, by position and weather. Ignores price and action points. */
export const claimableZones = (state: GameState, faction: FactionId): string[] =>
  Object.keys(state.zones).filter(zoneId => claimProblem(state, faction, zoneId) === null);
