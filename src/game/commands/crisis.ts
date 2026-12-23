// Crises: when one breaks out, and what the player's answer brings.
import type { FactionId, GameState, MilitaryUnitState, Resources } from '../../types/game';
import { generateCrisis, tensionPercent, tensionStep } from '../drama';
import type { CrisisChoice, CrisisEvent } from '../drama';
import { emit } from '../events';
import { UNIT_SPECS } from '../military';
import type { UnitType } from '../military';
import { chance, pick } from '../rng';
import { addResources, getTensionBetween, setZoneController, updateTension } from '../state';
import { unlockAchievement } from '../turns';
import { settleMatch } from '../victory';
import { deltaParts, shortName as nameOf, signed } from './effects';

/** At most one crisis at a time. */
export const rollCrisis = (state: GameState): void => {
  if (state.activeCrisis) return;
  const crisis: CrisisEvent | null = generateCrisis(state);
  if (!crisis) return;
  state.activeCrisis = {
    ...crisis,
    choices: crisis.choices.map(c => ({
      ...c,
      consequences: c.consequences as Record<string, unknown>,
      failureConsequences: c.failureConsequences as Record<string, unknown> | undefined,
    })),
  };
  emit(state, {
    kind: 'crisis',
    actor: 'world',
    importance: 3,
    target: crisis.instigator,
    zoneId: crisis.targetZone,
    title: crisis.title,
    text: crisis.description,
    data: { crisisId: crisis.id },
  });
};

type Consequences = CrisisChoice['consequences'];

const readyUnits = (state: GameState, faction: FactionId): MilitaryUnitState[] =>
  state.militaryUnits.filter(u => u.owner === faction && u.status !== 'destroyed');

const damageUnit = (unit: MilitaryUnitState, damage: number): boolean => {
  unit.strength = Math.max(0, unit.strength - damage);
  if (unit.strength <= 0) unit.status = 'destroyed';
  else if (unit.strength < 50) unit.status = 'damaged';
  return unit.status === 'destroyed';
};

/** `unitLoss` is a unit id, or "random_<type>" for any of the player's units of that kind (or any at all). */
const loseUnit = (state: GameState, which: string): string | null => {
  const units = readyUnits(state, state.playerFaction);
  const type = which.startsWith('random_') ? which.slice('random_'.length) : null;
  const sameType = units.filter(u => u.type === type);
  const pool = type ? (sameType.length > 0 ? sameType : units) : units.filter(u => u.id === which);
  if (pool.length === 0) return null;
  const unit = pick(state, pool);
  damageUnit(unit, unit.strength);
  return UNIT_SPECS[unit.type as UnitType]?.name ?? unit.type;
};

/**
 * `triggerCombat` is a short skirmish, not a full operation: one unit on each side, even odds.
 * The loser takes 45 damage and the winner 15. No zone changes hands. A side with no units loses nothing.
 */
const skirmish = (state: GameState, zoneId: string, attacker: FactionId): void => {
  const player = state.playerFaction;
  const zone = state.zones[zoneId];
  const mine = readyUnits(state, player);
  const local = mine.filter(u => u.location === zoneId);
  const defenders = local.length > 0 ? local : mine;
  const attackers = readyUnits(state, attacker);
  const defending = defenders.length > 0 ? pick(state, defenders) : null;
  const attacking = attackers.length > 0 ? pick(state, attackers) : null;
  const success = chance(state, 50);
  const losses = [
    ...(attacking ? [{ unit: attacking, damage: success ? 15 : 45 }] : []),
    ...(defending ? [{ unit: defending, damage: success ? 45 : 15 }] : []),
  ].map(({ unit, damage }) => ({
    unitId: unit.id,
    unitType: unit.type as UnitType,
    owner: unit.owner,
    damage,
    destroyed: damageUnit(unit, damage),
  }));
  const place = zone?.name ?? 'the High Arctic';
  const winner = nameOf(state, success ? attacker : player);
  emit(state, {
    kind: 'battle',
    actor: attacker,
    target: player,
    zoneId: zone ? zoneId : undefined,
    importance: 3,
    title: `Shots fired in ${place}`,
    text: `${nameOf(state, attacker)} and ${nameOf(state, player)} exchange fire. ${winner} comes off better; no territory changes hands.`,
    data: {
      attacker,
      defender: player,
      operation: 'strike',
      zoneId,
      success,
      captured: false,
      odds: 50,
      attackerUnits: attacking ? [attacking.type as UnitType] : [],
      defenderUnits: defending ? [defending.type as UnitType] : [],
      losses,
      description: `A stand-off in ${place} turned into a short exchange of fire.`,
      worldReaction: 'Governments call for calm.',
      tensionChange: 0,
      legitimacyCost: 0,
    },
  });
};

const tensionResult = (state: GameState, other: FactionId, amount: number): string => {
  const relation = getTensionBetween(state, state.playerFaction, other);
  const before = relation ? tensionPercent(relation.tensionLevel, relation.tensionValue) : 0;
  return `tension with ${nameOf(state, other)} ${signed(tensionStep(amount))} (was ${before} of 100)`;
};

/** True when chance decides how this choice turns out. */
export const isRisky = (choice: { successChance?: number }): boolean =>
  choice.successChance !== undefined && choice.successChance < 100;

/** Applies the player's choice for the active crisis. Rolls the chance itself. */
export const applyCrisisChoice = (state: GameState, choiceId: string): { success: boolean } => {
  const crisis = state.activeCrisis;
  const choice = crisis?.choices.find(c => c.id === choiceId);
  if (!crisis || !choice || state.outcome) return { success: false };

  const rolled = isRisky(choice);
  const success = !rolled || chance(state, choice.successChance!);
  const result = (success ? choice.consequences : choice.failureConsequences ?? {}) as Consequences;
  const player = state.playerFaction;
  const before = { ...state.factions[player].resources };
  addResources(state, player, {
    legitimacy: result.legitimacyChange ?? 0,
    economicOutput: result.economicChange ?? 0,
    influencePoints: result.influenceChange ?? 0,
    militaryReadiness: result.militaryReadinessChange ?? 0,
  });
  const after = state.factions[player].resources;
  const effects = deltaParts(
    Object.fromEntries((Object.keys(after) as (keyof Resources)[]).map(k => [k, after[k] - before[k]]))
  );
  result.tensionChange?.forEach(t => {
    if (t.faction !== player) effects.push(tensionResult(state, t.faction, t.amount));
  });
  if (result.unitLoss) {
    const lost = loseUnit(state, result.unitLoss);
    if (lost) effects.push(`one ${lost} lost`);
  }

  state.activeCrisis = null;
  emit(state, {
    kind: 'crisis_resolved',
    actor: player,
    target: crisis.instigator,
    zoneId: crisis.targetZone,
    importance: 2,
    title: rolled ? `${choice.label}: ${success ? 'it worked' : 'it backfired'}` : `${crisis.title}: ${choice.label}`,
    text: effects.length > 0 ? `Result: ${effects.join(', ')}.` : 'Nothing changes.',
    data: { crisisId: crisis.id, choiceId, success, rolled },
  });

  result.tensionChange?.forEach(t => {
    if (t.faction !== player) updateTension(state, player, t.faction, t.amount);
  });
  const handover = result.zoneControlChange;
  if (handover && state.zones[handover.zone]) {
    const previousOwner = state.zones[handover.zone].controller;
    setZoneController(state, handover.zone, handover.newController);
    emit(state, {
      kind: 'capture',
      actor: handover.newController,
      target: previousOwner ?? undefined,
      zoneId: handover.zone,
      importance: 3,
      title: `${nameOf(state, handover.newController)} takes ${state.zones[handover.zone].name}`,
      text: `${state.zones[handover.zone].name} changed hands as a result of the crisis.`,
      data: { previousOwner },
    });
  }
  if (result.triggerCombat) skirmish(state, result.triggerCombat.zone, result.triggerCombat.attacker);
  if (result.achievementUnlock) unlockAchievement(state, result.achievementUnlock);
  settleMatch(state);
  return { success };
};
