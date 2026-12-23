// The nuclear ladder: how readiness moves each turn, and the player's answers to an alert.
import type { GameState, NuclearReadinessLevel } from '../../types/game';
import { READINESS_NAMES, READINESS_ORDER, nextReadiness, nuclearHeat, tensionPercent, tensionStep } from '../drama';
import { emit } from '../events';
import { eventsThisTurn, trackOf } from '../history';
import { chance } from '../rng';
import { RULES } from '../rules';
import { addResources, updateTension } from '../state';
import { settleMatch } from '../victory';
import { shortName as nameOf } from './effects';

/** Legitimacy lost every turn at this readiness. */
export const readinessCost = (level: NuclearReadinessLevel): number =>
  level === 'defcon1' ? RULES.nuclear.legitimacyPerTurn.defcon1
    : level === 'defcon2' ? RULES.nuclear.legitimacyPerTurn.defcon2
      : 0;

const tensionCause = (state: GameState): string => {
  const { rival } = nuclearHeat(state);
  if (!rival) return 'No nuclear power is involved';
  const relation = state.relations.find(r => r.factions.includes(rival) && r.factions.includes(state.playerFaction))!;
  const level = relation.tensionLevel === 'conflict' ? 'open conflict' : relation.tensionLevel;
  return `Relations with ${nameOf(state, rival)} are at ${level} (tension ${tensionPercent(relation.tensionLevel, relation.tensionValue)} of 100)`;
};

const announceReadiness = (state: GameState, from: NuclearReadinessLevel, to: NuclearReadinessLevel, cause: string): void => {
  const rising = READINESS_ORDER.indexOf(to) > READINESS_ORDER.indexOf(from);
  const cost = readinessCost(to);
  emit(state, {
    kind: 'nuclear',
    actor: 'world',
    target: nuclearHeat(state).rival ?? undefined,
    importance: rising && cost > 0 ? 3 : rising || cost > 0 ? 2 : 1,
    title: rising ? `Nuclear readiness rises to ${READINESS_NAMES[to]}` : `Nuclear readiness eases to ${READINESS_NAMES[to]}`,
    text: `${cause}.${cost > 0 ? ` You lose ${cost} legitimacy every turn at this level.` : ''}`,
    data: { from, to, cause },
  });
};

const startNuclearWar = (state: GameState, cause: string): void => {
  trackOf(state).nuclearWar = { cause };
  state.nuclearPrompt = null;
};

/** Once per turn: moves readiness one step towards what the tension calls for, and charges for it. */
export const stepNuclear = (state: GameState): void => {
  const track = trackOf(state);
  const { warChancePerTurn } = RULES.nuclear;

  // Standing at DEFCON 1, whether by choice or by silence, gets one warning and then becomes a gamble.
  if (track.lastReadiness === 'defcon1' && state.nuclearReadiness === 'defcon1' && !track.talked) {
    track.turnsOnTheBrink++;
    const turns = track.turnsOnTheBrink;
    if (turns > 1 && chance(state, (turns - 1) * warChancePerTurn)) {
      startNuclearWar(state, `After ${turns} turns at DEFCON 1 a false alarm was taken for the real thing.`);
      return;
    }
    emit(state, {
      kind: 'nuclear',
      actor: 'world',
      importance: 3,
      title: 'Launch crews are close to breaking point',
      text: `You have stood at DEFCON 1 for ${turns} ${turns === 1 ? 'turn' : 'turns'} without backing down. Another turn like this carries a ${Math.min(100, turns * warChancePerTurn)}% chance of nuclear war.`,
      data: { from: 'defcon1', to: 'defcon1', cause: 'Forces stay on a hair trigger' },
    });
  } else {
    track.turnsOnTheBrink = 0;
  }
  track.talked = false;

  // A nuclear alert ordered since last turn holds until the next one, and its own cause is the one to show.
  const from = state.nuclearReadiness;
  const raised = READINESS_ORDER.indexOf(from) > READINESS_ORDER.indexOf(track.lastReadiness);
  const to = raised ? from : nextReadiness(from, nuclearHeat(state).heat);
  const alert = raised ? eventsThisTurn(state).filter(e => e.kind === 'nuclear').pop() : undefined;
  const cause = alert?.kind === 'nuclear' ? alert.data.cause.replace(/\.$/, '') : tensionCause(state);
  state.nuclearReadiness = to;
  track.lastReadiness = to;
  if (to !== from) announceReadiness(state, from, to, cause);

  const cost = readinessCost(to);
  if (cost === 0) {
    state.nuclearPrompt = null;
    return;
  }
  addResources(state, state.playerFaction, { legitimacy: -cost });
  if (to === from)
    emit(state, {
      kind: 'world',
      actor: 'world',
      title: `${READINESS_NAMES[to]} costs you ${cost} legitimacy`,
      text: `${cause}. Lower the tension to bring readiness down.`,
      data: { eventId: 'nuclear_cost' },
    });
  // DEFCON 1 asks every turn. DEFCON 2 asks when it is reached.
  if (to !== from || raised || to === 'defcon1' || state.nuclearPrompt) state.nuclearPrompt = { level: to, cause };
};

/**
 * The player's answer to a nuclear prompt.
 * - escalate: a first strike. Always ends the match in defeat.
 * - maintain: holds the current level. At DEFCON 1, holding turn after turn risks an accidental war.
 * - deescalate: a back channel that usually lowers tension with the hottest rival; failing costs influence.
 */
export const resolveNuclear = (
  state: GameState,
  choice: 'escalate' | 'maintain' | 'deescalate'
): { success: boolean } => {
  if (state.outcome || !state.nuclearPrompt) return { success: false };
  const level = state.nuclearReadiness;
  const track = trackOf(state);
  const rival = nuclearHeat(state).rival;
  const rivalName = rival ? nameOf(state, rival) : 'the other side';
  state.nuclearPrompt = null;

  if (choice === 'escalate') {
    startNuclearWar(state, `You ordered a first strike against ${rivalName}, and the answer came within minutes.`);
    settleMatch(state);
    return { success: false };
  }

  if (choice === 'maintain') {
    emit(state, {
      kind: 'nuclear',
      actor: state.playerFaction,
      target: rival ?? undefined,
      title: `You hold at ${READINESS_NAMES[level]}`,
      text: `Forces stay ready. This costs ${readinessCost(level)} legitimacy every turn${
        level === 'defcon1' ? ', and every turn without talks makes an accidental launch more likely' : ''
      }.`,
      data: { from: level, to: level, cause: 'You chose to hold' },
    });
    return { success: true };
  }

  track.talked = true;
  const { deescalateChance, deescalateRelief } = RULES.nuclear;
  if (!rival || !chance(state, deescalateChance)) {
    addResources(state, state.playerFaction, { influencePoints: -15 });
    emit(state, {
      kind: 'nuclear',
      actor: state.playerFaction,
      target: rival ?? undefined,
      importance: 2,
      title: `${rivalName} rejects your back channel`,
      text: `The offer leaks and costs you 15 influence. Readiness stays at ${READINESS_NAMES[level]}.`,
      data: { from: level, to: level, cause: 'De-escalation failed' },
    });
    return { success: false };
  }
  updateTension(state, state.playerFaction, rival, -deescalateRelief);
  const to = nextReadiness(level, nuclearHeat(state).heat);
  state.nuclearReadiness = to;
  track.lastReadiness = to;
  emit(state, {
    kind: 'nuclear',
    actor: state.playerFaction,
    target: rival,
    importance: 2,
    title: `${rivalName} agrees to step back`,
    text: `Tension with ${rivalName} falls by up to ${tensionStep(deescalateRelief)}, on a scale of 100. Readiness is now ${READINESS_NAMES[to]}.`,
    data: { from: level, to, cause: 'Back-channel talks worked' },
  });
  return { success: true };
};
