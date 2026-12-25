// The nuclear ladder: how readiness moves each turn, and the standoff at its top.
// A standoff (DEFCON 2 or worse) lasts three turns at most. It ends when the player steps back, when the rival does,
// when tension falls, or when the Arctic Council gets both sides into one video call. Every price and every chance is shown beforehand.
import type { FactionId, GameState, NuclearReadinessLevel } from '../../types/game';
import { READINESS_NAMES, READINESS_ORDER, nextReadiness, nuclearHeat, tensionHeat, tensionPercent } from '../drama';
import { emit } from '../events';
import { eventsThisTurn, trackOf } from '../history';
import { chance } from '../rng';
import { RULES } from '../rules';
import { addResources, getTensionBetween, updateTension } from '../state';
import { settleMatch } from '../victory';
import { shortName as nameOf } from './effects';

const N = RULES.nuclear;

/** The player and one nuclear power, eye to eye. Stored in the match while it lasts. */
export interface Standoff {
  rival: FactionId;
  startedTurn: number;
  /** Turns that have ended in it. The one it began in counts. */
  turns: number;
}

declare module '../../types/game' {
  interface GameState {
    standoff?: Standoff;
    /** After a standoff both sides talk again. Until this turn has ended, readiness stays below DEFCON 2. */
    hotlineUntil?: number;
  }
}

const isAlarm = (level: NuclearReadinessLevel): boolean => level === 'defcon2' || level === 'defcon1';

/** Legitimacy lost as a turn ends at this readiness, in the first, second or third turn of a standoff. */
export const readinessCost = (level: NuclearReadinessLevel, turn = 1): number =>
  isAlarm(level) ? N.toll.perTurn * turn + (level === 'defcon1' ? N.toll.atDefcon1 : 0) : 0;

/** The standoff under way. One that an older save or an alert has brought about starts at its first turn. */
const standoffOf = (state: GameState): Standoff | null => {
  if (!isAlarm(state.nuclearReadiness)) return null;
  const { rival } = nuclearHeat(state);
  return state.standoff ?? (rival ? { rival, startedTurn: state.turn, turns: 1 } : null);
};

/** A nuclear alert ordered since the last turn ended holds until the next one. */
const wasRaised = (state: GameState): boolean =>
  READINESS_ORDER.indexOf(state.nuclearReadiness) > READINESS_ORDER.indexOf(trackOf(state).lastReadiness);

/** Where readiness goes as this turn ends, if nobody steps back. */
const readinessAhead = (state: GameState): NuclearReadinessLevel => {
  if (wasRaised(state)) return state.nuclearReadiness;
  const next = nextReadiness(state.nuclearReadiness, nuclearHeat(state).heat);
  const kept = state.turn < N.fromTurn || state.turn <= (state.hotlineUntil ?? 0);
  return kept && !state.standoff && isAlarm(next) && !isAlarm(state.nuclearReadiness) ? 'defcon3' : next;
};

/** Legitimacy that the end of this turn takes for high readiness, if the rival does not step back first. */
export const nuclearToll = (state: GameState): number => {
  const to = readinessAhead(state);
  if (!isAlarm(to)) return 0;
  const turn = (standoffOf(state)?.turns ?? 0) + 1;
  return turn > N.maxTurns ? N.settlement.legitimacy : readinessCost(to, turn);
};

/** Chance that the rival steps back first as this turn ends. */
const blinkChance = (state: GameState, { rival, turns }: Standoff): number => {
  const { perTurn, shaky, shakyBelow } = N.blink;
  const nerve = N.blink[rival as 'usa' | 'russia' | 'china'] ?? 0;
  return nerve + (turns - 1) * perTurn + (state.factions[rival].resources.legitimacy < shakyBelow ? shaky : 0);
};

/** Chance of nuclear war as this turn ends, if the player holds. Only ever above zero at DEFCON 1. */
const warRisk = (state: GameState): number =>
  state.nuclearReadiness === 'defcon1' ? Math.min(100, (trackOf(state).turnsOnTheBrink + 1) * N.warChancePerTurn) : 0;

export interface StandoffView {
  rival: FactionId;
  rivalName: string;
  level: NuclearReadinessLevel;
  /** 1 to `maxTurns`. */
  turn: number;
  maxTurns: number;
  /** The next turn's end settles it, whatever the player does. */
  last: boolean;
  /** Always works. */
  stepBack: { influence: number; legitimacy: number };
  /** What holding brings when this turn ends. Chances in percent. */
  hold: {
    blink: number;
    war: number;
    prize: { influence: number; legitimacy: number };
    /** Lost when the rival does not step back. */
    price: { influence: number; legitimacy: number };
  };
}

/** Everything a screen needs to show the standoff with its numbers. Null when there is none. */
export const standoffView = (state: GameState): StandoffView | null => {
  const standoff = standoffOf(state);
  if (!standoff) return null;
  const last = standoff.turns >= N.maxTurns;
  return {
    rival: standoff.rival, rivalName: nameOf(state, standoff.rival), level: state.nuclearReadiness,
    turn: Math.min(standoff.turns, N.maxTurns), maxTurns: N.maxTurns, last,
    stepBack: { ...N.stepBack },
    hold: {
      blink: blinkChance(state, standoff), war: warRisk(state), prize: { ...N.blinkPrize },
      price: last ? { ...N.settlement } : { influence: 0, legitimacy: readinessCost(state.nuclearReadiness, standoff.turns + 1) },
    },
  };
};

/** What holding means, in plain sentences. */
export const describeHold = ({ rivalName, last, hold }: StandoffView): string => [
  hold.war > 0 ? `${hold.war}% chance of nuclear war when this turn ends.` : '',
  `${hold.blink}% chance that ${rivalName} steps back first: you gain ${hold.prize.influence} influence and ${hold.prize.legitimacy} legitimacy.`,
  last ? `If not, the Arctic Council ends it by video call: you lose ${hold.price.influence} influence and ${hold.price.legitimacy} legitimacy.`
    : `If not, you lose ${hold.price.legitimacy} legitimacy and it goes on.`,
].filter(Boolean).join(' ');

const tensionCause = (state: GameState): string => {
  const { rival } = nuclearHeat(state);
  if (!rival) return 'No nuclear power is involved';
  const relation = state.relations.find(r => r.factions.includes(rival) && r.factions.includes(state.playerFaction))!;
  const level = relation.tensionLevel === 'conflict' ? 'open conflict' : relation.tensionLevel;
  return `Relations with ${nameOf(state, rival)} are at ${level} (tension ${tensionPercent(relation.tensionLevel, relation.tensionValue)} of 100)`;
};

const announceReadiness = (state: GameState, from: NuclearReadinessLevel, to: NuclearReadinessLevel, cause: string, cost: number): void => {
  const rising = READINESS_ORDER.indexOf(to) > READINESS_ORDER.indexOf(from);
  const war = to === 'defcon1' ? ` Every turn you hold there carries a chance of nuclear war, ${N.warChancePerTurn}% at first.` : '';
  emit(state, {
    kind: 'nuclear',
    actor: 'world',
    target: nuclearHeat(state).rival ?? undefined,
    importance: rising && cost > 0 ? 3 : rising || cost > 0 ? 2 : 1,
    title: rising ? `Nuclear readiness rises to ${READINESS_NAMES[to]}` : `Nuclear readiness eases to ${READINESS_NAMES[to]}`,
    text: `${cause}.${cost > 0 ? ` You lose ${cost} legitimacy, and more each turn. It is over in ${N.maxTurns} turns at most.${war}` : ''}`,
    data: { from, to, cause },
  });
};

const startNuclearWar = (state: GameState, cause: string): void => {
  trackOf(state).nuclearWar = { cause };
  state.nuclearPrompt = null;
};

/** Both sides stand down. Tension with the rival falls, and the hotline keeps readiness below DEFCON 2 for a while. */
const standDown = (state: GameState, rival: FactionId): void => {
  const track = trackOf(state);
  const relation = getTensionBetween(state, state.playerFaction, rival);
  const heat = relation ? tensionHeat(relation.tensionLevel, relation.tensionValue) : 0;
  if (heat > N.calmTo) updateTension(state, state.playerFaction, rival, N.calmTo - heat);
  state.nuclearReadiness = 'defcon3';
  track.lastReadiness = 'defcon3';
  track.turnsOnTheBrink = 0;
  closeStandoff(state);
};

const closeStandoff = (state: GameState): void => {
  delete state.standoff;
  state.hotlineUntil = state.turn + N.hotlineTurns;
  state.nuclearPrompt = null;
};

const hotline = (state: GameState): string => `Readiness stays below DEFCON 2 until turn ${state.hotlineUntil}.`;

/** Once per turn: moves readiness one step towards what the tension calls for, and moves a standoff towards its end. */
export const stepNuclear = (state: GameState): void => {
  const track = trackOf(state);
  const from = state.nuclearReadiness;
  const raised = wasRaised(state);
  const standoff = standoffOf(state);
  const to = readinessAhead(state);

  if (!isAlarm(to)) {
    state.nuclearReadiness = to;
    track.lastReadiness = to;
    track.turnsOnTheBrink = 0;
    if (to !== from) announceReadiness(state, from, to, tensionCause(state), 0);
    if (standoff) closeStandoff(state);
    else state.nuclearPrompt = null;
    return;
  }

  // The player has seen the chances below and chose to hold. An alert ordered this turn was no such choice yet.
  if (standoff && !raised) {
    const { rival, turns } = standoff;
    const name = nameOf(state, rival);
    if (chance(state, warRisk(state))) {
      startNuclearWar(state, `You held at DEFCON 1, and a false alarm was taken for the real thing.`);
      return;
    }
    if (chance(state, blinkChance(state, standoff))) {
      const { influence, legitimacy } = N.blinkPrize;
      addResources(state, rival, { influencePoints: -influence, legitimacy: -legitimacy });
      addResources(state, state.playerFaction, { influencePoints: influence, legitimacy });
      standDown(state, rival);
      emit(state, {
        kind: 'nuclear', actor: rival, target: state.playerFaction, importance: 3,
        title: `${name} steps back first`,
        text: `You held your nerve: +${influence} influence, +${legitimacy} legitimacy. ${name} loses as much. ${hotline(state)}`,
        data: { from, to: 'defcon3', cause: `${name} called its forces back` },
      });
      return;
    }
    if (turns >= N.maxTurns) {
      const { influence, legitimacy } = N.settlement;
      [state.playerFaction, rival].forEach(f => addResources(state, f, { influencePoints: -influence, legitimacy: -legitimacy }));
      standDown(state, rival);
      emit(state, {
        kind: 'nuclear', actor: 'world', target: rival, importance: 3,
        title: `The Arctic Council ends the standoff with ${name}`,
        text: `It took a video call in which nobody could find the button, and both sides were on mute when the ultimatums were read. `
          + `Nobody stepped back, so both pay: -${influence} influence, -${legitimacy} legitimacy. ${hotline(state)}`,
        data: { from, to: 'defcon3', cause: 'The Arctic Council held a video call, and nobody found the button' },
      });
      return;
    }
  }

  const alert = raised ? eventsThisTurn(state).filter(e => e.kind === 'nuclear').pop() : undefined;
  const cause = alert?.kind === 'nuclear' ? alert.data.cause.replace(/\.$/, '') : tensionCause(state);
  const turns = (standoff?.turns ?? 0) + 1;
  const cost = readinessCost(to, Math.min(turns, N.maxTurns));
  track.turnsOnTheBrink = from === 'defcon1' && to === 'defcon1' && !raised ? track.turnsOnTheBrink + 1 : 0;
  state.nuclearReadiness = to;
  track.lastReadiness = to;
  state.standoff = {
    rival: standoff?.rival ?? nuclearHeat(state).rival!, startedTurn: standoff?.startedTurn ?? state.turn, turns: Math.min(turns, N.maxTurns),
  };
  addResources(state, state.playerFaction, { legitimacy: -cost });
  if (to !== from) {
    announceReadiness(state, from, to, cause, cost);
  } else {
    const view = standoffView(state)!;
    emit(state, {
      kind: 'nuclear', actor: 'world', target: view.rival, importance: 3,
      title: view.last ? `Last turn of the standoff with ${view.rivalName}` : `The standoff with ${view.rivalName} goes on`,
      text: `Turn ${view.turn} of ${view.maxTurns} at ${READINESS_NAMES[to]}. You lose ${cost} legitimacy.${
        view.hold.war > 0 ? ` If you hold, there is a ${view.hold.war}% chance of nuclear war.` : ''}`,
      data: { from, to, cause },
    });
  }
  state.nuclearPrompt = { level: to, cause };
};

/**
 * The player's answer to a nuclear prompt. It comes back every turn while the standoff lasts.
 * - escalate: a first strike. Always ends the match in defeat.
 * - maintain: holds. The end of the turn brings what standoffView said.
 * - deescalate: steps back for a price. It always works.
 */
export const resolveNuclear = (
  state: GameState,
  choice: 'escalate' | 'maintain' | 'deescalate'
): { success: boolean } => {
  if (state.outcome || !state.nuclearPrompt) return { success: false };
  const level = state.nuclearReadiness;
  const track = trackOf(state);
  const rival = standoffOf(state)?.rival ?? nuclearHeat(state).rival;
  const rivalName = rival ? nameOf(state, rival) : 'the other side';
  state.nuclearPrompt = null;

  if (choice === 'escalate') {
    startNuclearWar(state, `You ordered a first strike against ${rivalName}, and the answer came within minutes.`);
    settleMatch(state);
    return { success: false };
  }

  if (choice === 'maintain') {
    const view = standoffView(state);
    emit(state, {
      kind: 'nuclear',
      actor: state.playerFaction,
      target: rival ?? undefined,
      title: `You hold at ${READINESS_NAMES[level]}`,
      text: view ? describeHold(view) : 'Forces stay ready.',
      data: { from: level, to: level, cause: 'You chose to hold' },
    });
    return { success: true };
  }

  track.talked = true;
  if (!rival) return { success: false };
  const { influencePoints, legitimacy } = state.factions[state.playerFaction].resources;
  // It must never cost the government: the last point of legitimacy stays.
  const paid = {
    influence: Math.min(N.stepBack.influence, Math.floor(influencePoints)),
    legitimacy: Math.min(N.stepBack.legitimacy, Math.max(0, Math.ceil(legitimacy) - 1)),
  };
  addResources(state, state.playerFaction, { influencePoints: -paid.influence, legitimacy: -paid.legitimacy });
  standDown(state, rival);
  emit(state, {
    kind: 'nuclear',
    actor: state.playerFaction,
    target: rival,
    importance: 2,
    title: `${rivalName} agrees to step back`,
    text: `You made the first move: -${paid.influence} influence, -${paid.legitimacy} legitimacy. Readiness is now DEFCON 3. ${hotline(state)}`,
    data: { from: level, to: 'defcon3', cause: 'Back-channel talks worked' },
  });
  return { success: true };
};
