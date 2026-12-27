// Crises: when one breaks out, and what the player's answer brings.
import type { CrisisEventState, FactionId, GameState, MilitaryUnitState, Resources } from '../../types/game';
import { eventSeverity } from '../difficulty';
import { generateCrisis, noteCrisisAnswer, tensionPercent, tensionStep } from '../drama';
import type { CrisisChoice, CrisisEvent } from '../drama';
import { emit } from '../events';
import { UNIT_SPECS } from '../military';
import { crisesCanWait, crisisSize } from '../modifiers';
import type { UnitType } from '../military';
import { chance, pick } from '../rng';
import { RULES, pay } from '../rules';
import type { ActionCost } from '../rules';
import type { CommandPreview } from '../session';
import { addResources, getTensionBetween, setZoneController, updateTension } from '../state';
import { unlockAchievement } from '../turns';
import { groundRockets, launchReady } from '../space';
import { settleMatch } from '../victory';
import { affordable, deltaParts, refuse, shortName as nameOf, signed } from './effects';

declare module '../../types/game' {
  interface CrisisEventState {
    /** How often the player has put the answer off. */
    deferred?: number;
    /** The last turn on which it can be answered. Missing in older saves: then it must be answered now. */
    dueTurn?: number;
    /** The turn on which it was last put off. */
    deferredTurn?: number;
    /** What happens when nobody answers in time. Missing when it cannot wait. */
    timeout?: { text: string; consequences: Record<string, unknown> };
  }
}

/** Turns left to answer, this one included. */
export const crisisTurnsLeft = (crisis: CrisisEventState): number =>
  crisis.dueTurn === undefined ? 1 : Math.max(1, crisis.turnsToRespond);

/** True while the crisis still wants a decision this turn: an answer, or "later". End Turn waits for it. */
export const crisisPending = (state: GameState): boolean =>
  !!state.activeCrisis && state.activeCrisis.deferredTurn !== state.turn;

/** Whether the player may put it off at all. */
export const canWait = (crisis: CrisisEventState): boolean =>
  !!crisis.timeout && crisis.dueTurn !== undefined && crisis.urgency !== 'immediate';

/** Influence for waiting one more turn. It rises each time. On the last turn waiting costs what running out of time brings. */
export const deferralCost = (crisis: CrisisEventState): ActionCost => ({
  ap: 0,
  ip: crisisTurnsLeft(crisis) > 1 ? RULES.crises.deferCost * ((crisis.deferred ?? 0) + 1) : 0,
});

export const checkDeferral = (state: GameState): CommandPreview => {
  const crisis = state.activeCrisis;
  if (!crisis) return refuse({ ap: 0 }, 'There is no crisis to put off.');
  if (!canWait(crisis)) return refuse({ ap: 0 }, 'This one cannot wait. Choose an answer.');
  if (!crisisPending(state)) return refuse({ ap: 0 }, 'You have already put it off this turn.');
  return affordable(state, state.playerFaction, deferralCost(crisis));
};

/** Assumes checkDeferral passed. */
export const deferCrisis = (state: GameState): void => {
  const crisis = state.activeCrisis!;
  const cost = deferralCost(crisis);
  const left = crisisTurnsLeft(crisis);
  pay(state, state.playerFaction, cost);
  crisis.deferred = (crisis.deferred ?? 0) + 1;
  crisis.deferredTurn = state.turn;
  emit(state, {
    kind: 'crisis',
    actor: state.playerFaction,
    target: crisis.instigator,
    zoneId: crisis.targetZone,
    title: left > 1 ? `${crisis.title}: you wait` : `${crisis.title}: no answer`,
    text: left > 1
      ? `Waiting cost ${cost.ip} influence. ${left === 2 ? 'Next turn is the last chance to answer.' : `${left - 1} turns are left to answer.`}`
      : 'Time runs out when this turn ends.',
    data: { crisisId: crisis.id },
  });
};

type Consequences = CrisisChoice['consequences'];

/** Makes what it takes from the player bigger or smaller. What it gives stays the same. Always whole numbers. */
export const scaleDamage = (consequences: Consequences, severity: number): Consequences => {
  if (severity === 1) return consequences;
  const scaled = (n: number): number => Math.sign(n) * Math.max(1, Math.round(Math.abs(n) * severity));
  const loss = (n: number | undefined): number | undefined => (n !== undefined && n < 0 ? scaled(n) : n);
  const result = { ...consequences };
  for (const key of ['legitimacyChange', 'economicChange', 'influenceChange', 'militaryReadinessChange'] as const)
    if (result[key] !== undefined) result[key] = loss(result[key]);
  if (result.tensionChange)
    result.tensionChange = result.tensionChange.map(t => (t.amount > 0 ? { ...t, amount: scaled(t.amount) } : t));
  return result;
};

/** Counts an open crisis down, or lets its time run out. Otherwise a new one may break out. At most one at a time. */
export const stepCrisis = (state: GameState): void => {
  const crisis = state.activeCrisis;
  if (!crisis) {
    rollCrisis(state);
    return;
  }
  if (crisis.timeout && crisis.dueTurn !== undefined && state.turn >= crisis.dueTurn) {
    runOut(state);
    return;
  }
  crisis.turnsToRespond = Math.max(1, crisis.turnsToRespond - 1);
};

/** At most one crisis at a time. */
export const rollCrisis = (state: GameState): void => {
  if (state.activeCrisis) return;
  const drawn: CrisisEvent | null = generateCrisis(state);
  if (!drawn) return;
  const crisis: CrisisEvent = crisesCanWait(state) ? drawn
    : { ...drawn, urgency: 'immediate', turnsToRespond: 1, timeout: undefined };
  // The difficulty is worked in here, once, so the numbers on the card are the numbers that apply.
  const severity = eventSeverity(state) * crisisSize(state);
  const sized = (c: Consequences): Record<string, unknown> => scaleDamage(c, severity) as Record<string, unknown>;
  state.activeCrisis = {
    ...crisis,
    choices: crisis.choices.map(c => ({
      ...c,
      consequences: sized(c.consequences),
      failureConsequences: c.failureConsequences && sized(c.failureConsequences),
    })),
    timeout: crisis.timeout && { text: crisis.timeout.text, consequences: sized(crisis.timeout.consequences) },
    // It breaks out while this turn ends, and the player first sees it on the next.
    dueTurn: state.turn + crisis.turnsToRespond,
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
  carryOut(state, crisis, {
    choiceId, success, rolled,
    result: (success ? choice.consequences : choice.failureConsequences ?? {}) as Consequences,
    title: rolled ? `${choice.label}: ${success ? 'it worked' : 'it backfired'}` : `${crisis.title}: ${choice.label}`,
  });
  settleMatch(state);
  return { success };
};

/** The id reported when nobody answered. */
export const TIMEOUT_CHOICE = 'timeout';

const runOut = (state: GameState): void => {
  const crisis = state.activeCrisis!;
  carryOut(state, crisis, {
    choiceId: TIMEOUT_CHOICE, success: false, rolled: false, result: crisis.timeout!.consequences as Consequences,
    title: `${crisis.title}: time ran out`, story: crisis.timeout!.text,
  });
};

interface CrisisResult {
  choiceId: string;
  success: boolean;
  rolled: boolean;
  result: Consequences;
  title: string;
  /** Said before the numbers. */
  story?: string;
}

/** Ends the crisis: every consequence, then what was reported. An answer and a missed deadline both come through here. */
const carryOut = (state: GameState, crisis: CrisisEventState, { choiceId, success, rolled, result, title, story }: CrisisResult): void => {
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

  if (result.launchDelay) {
    groundRockets(state, player, result.launchDelay);
    effects.push(`no launch before turn ${launchReady(state, player)}`);
  }

  noteCrisisAnswer(state, crisis, choiceId, success);
  state.activeCrisis = null;
  emit(state, {
    kind: 'crisis_resolved',
    actor: player,
    target: crisis.instigator,
    zoneId: crisis.targetZone,
    importance: 2,
    title,
    text: `${story ? `${story} ` : ''}${effects.length > 0 ? `Result: ${effects.join(', ')}.` : 'Nothing changes.'}`,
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
};
