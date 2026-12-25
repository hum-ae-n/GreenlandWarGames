// Three acts and the pact against whoever leads. Interfaces: docs/v3/CONTRACTS.md, section 7.
// Imports types only: the rules read this file, and so does the music, which must never load the rules. What happens here is
// announced by stories.ts, which runs right after it.
import type { FactionId, GameState } from '../types/game';

export type ActNumber = 1 | 2 | 3;

/** First turn of each act. */
export const ACT_STARTS: Record<ActNumber, number> = { 1: 1, 2: 7, 3: 15 };

export const actOf = (turn: number): ActNumber => (turn >= ACT_STARTS[3] ? 3 : turn >= ACT_STARTS[2] ? 2 : 1);

export interface ActInfo {
  number: ActNumber;
  /** "Act II" */
  label: string;
  title: string;
  /** One line that sets the mood. */
  mood: string;
  /** What changes, in two or three words. */
  ruleName: string;
  /** The rule itself, with its numbers. */
  rule: string;
}

export const ACTS: Record<ActNumber, ActInfo> = {
  1: {
    number: 1, label: 'Act I', title: 'The ice opens',
    mood: 'Nobody is in a hurry yet. That is about to change.',
    ruleName: 'Open claims',
    rule: 'An empty zone goes to the first power that claims it. Offers begin on turn 4 and contests on turn 5.',
  },
  2: {
    number: 2, label: 'Act II', title: 'The race to build',
    mood: 'Every harbour wants a crane, and every crane wants a flag.',
    ruleName: 'Ambitions and crash programmes',
    rule: 'Say what you want to win by and it gets nearer, for you and for three others. The first grand project stage each turn takes no action point.',
  },
  3: {
    number: 3, label: 'Act III', title: 'No more neutral water',
    mood: 'Six turns are left, and everyone can count.',
    ruleName: 'Double contests',
    rule: 'Contests that open from now on are worth twice the points.',
  },
};

/** News with a full-screen card of its own. The film and the briefing do not tell it a second time. */
export const hasCard = (eventId: string): boolean => ['act_2', 'act_3', 'pact_formed', 'final_countdown'].includes(eventId);

export const PACT = {
  /** Support that each campaign order of a member against the leader brings on top. */
  bonus: 10,
  /** The first turn on which a pact can stand before the last act. */
  fromTurn: 12,
  /** The lead that frightens the others before the last act, and in it. */
  wideLead: 130,
  lateLead: 70,
  /** With fewer members there is no pact. */
  members: 2,
  /** Turns after the end of one pact before the next. */
  rest: 5,
  /** The last turn on which one can form. Later it would change nothing. */
  untilTurn: 18,
} as const;

/** Great powers that have joined against the leader. Stored in the match. */
export interface Pact {
  against: FactionId;
  members: FactionId[];
  /** The first turn on which it counts. */
  startedTurn: number;
  /** Points by which the leader was ahead when it formed. */
  lead?: number;
}

declare module '../types/game' {
  interface GameState {
    pact?: Pact;
    /** The last pact that ended: the turn, whom it was aimed at, why, and whether that has been announced. */
    pactEnded?: { turn: number; against: FactionId; why: string; told: boolean };
  }
}

/** The same four as MAJOR_FACTIONS in rules.ts, which this file must not load. */
const POWERS: readonly FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** A power as it stands inside a sentence. */
export const nameInText = (state: GameState, faction: FactionId): string =>
  `${faction === 'usa' || faction === 'eu' ? 'the ' : ''}${state.factions[faction].shortName}`;

const upper = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const listed = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/** The leader in points, with the same tie-breaks as the table, and how far it is ahead of the second. */
const leaderOf = (state: GameState): { leader: FactionId; lead: number } => {
  const zones = (f: FactionId): number => Object.values(state.zones).filter(z => z.controller === f).length;
  const [first, second] = POWERS
    .map(f => ({ f, points: state.factions[f].victoryPoints, zones: zones(f), standing: state.factions[f].resources.legitimacy }))
    .sort((a, b) => b.points - a.points || b.zones - a.zones || b.standing - a.standing);
  return { leader: first.f, lead: first.points - second.points };
};

const areFriends = (state: GameState, a: FactionId, b: FactionId): boolean =>
  state.relations.some(r => r.factions.includes(a) && r.factions.includes(b) && r.tensionLevel === 'cooperation');

/**
 * Who joins against this leader. Friends of the leader stay out. When the player leads, that can prevent the pact altogether;
 * a rival who leads has to live with former friends. The player is never signed up without being asked.
 */
const willing = (state: GameState, leader: FactionId): FactionId[] => {
  const others = POWERS.filter(f => f !== leader && f !== state.playerFaction);
  const cool = others.filter(f => !areFriends(state, f, leader));
  if (cool.length >= PACT.members) return cool;
  return leader === state.playerFaction ? [] : others;
};

/** Ends the pact, if there is one. `told` when the caller announces it. */
export const endPact = (state: GameState, why: string, told: boolean): void => {
  if (!state.pact) return;
  state.pactEnded = { turn: state.turn, against: state.pact.against, why, told };
  delete state.pact;
};

/** One member walks out. True when that was the end of the pact. */
export const leavePact = (state: GameState, member: FactionId): boolean => {
  if (!state.pact?.members.includes(member)) return false;
  state.pact.members = state.pact.members.filter(f => f !== member);
  if (state.pact.members.length >= PACT.members) return false;
  endPact(state, `${upper(nameInText(state, member))} has made its own peace, and one power alone is not a pact.`, true);
  return true;
};

export const joinPact = (state: GameState, member: FactionId): void => {
  if (state.pact && state.pact.against !== member && !state.pact.members.includes(member)) state.pact.members.push(member);
};

/** Opens the act that begins with the coming turn, and forms or dissolves the pact. Called by resolveTurn before the turn moves on. */
export const stepActs = (state: GameState): void => {
  const next = state.turn + 1;
  const { leader, lead } = leaderOf(state);
  if (state.pact) {
    if (leader !== state.pact.against) endPact(state, `${upper(nameInText(state, state.pact.against))} no longer leads.`, false);
    return;
  }
  // One headline at a time: the turn that opens an act belongs to the act.
  if (next < PACT.fromTurn || next > PACT.untilTurn || next === ACT_STARTS[actOf(next)]) return;
  if (state.pactEnded && next - state.pactEnded.turn <= PACT.rest) return;
  if (lead < (actOf(next) === 3 ? PACT.lateLead : PACT.wideLead)) return;
  const members = willing(state, leader);
  if (members.length >= PACT.members) state.pact = { against: leader, members, startedTurn: next, lead };
};

/** True when the next stage of a grand project takes no action point from this power this turn. */
export const stageIsFree = (state: GameState, faction: FactionId): boolean =>
  actOf(state.turn) === 2 && !(state.grandProjects ?? []).some(p => p.lastPaid[faction] === state.turn);

/** Multiplies the victory points of a contest that opens now. While a turn is being resolved, that is one for the next turn. */
export const contestFactor = (state: GameState): number =>
  (actOf(state.phase === 'planning' ? state.turn : state.turn + 1) === 3 ? 2 : 1);

/** Added to what one order brings a campaign of `by` against `holder`. */
export const pactBonus = (state: GameState, by: FactionId, holder: FactionId): number =>
  (state.pact?.against === holder && state.pact.members.includes(by) ? PACT.bonus : 0);

/** The parts of the story of a pact, each a full sentence. Null when there is none. */
export const pactParts = (state: GameState): { who: string; cause: string; effect: string; end: string } | null => {
  const { pact } = state;
  if (!pact) return null;
  const you = pact.against === state.playerFaction;
  const them = nameInText(state, pact.against);
  return {
    who: `${upper(listed(pact.members.map(f => nameInText(state, f))))} stand together against ${them}.`,
    cause: `${upper(them)} was ${pact.lead ? `${pact.lead} points ` : ''}ahead when they signed.`,
    effect: `Each campaign order of a member against ${them} wins ${PACT.bonus} more support.`,
    end: you
      ? 'Buy it off or win over a member: look under your offers. It also ends when you no longer lead.'
      : `It ends when ${them} no longer leads.`,
  };
};

/** Members, cause and effect in a few plain sentences, or null when there is no pact. */
export const describePact = (state: GameState): string | null => {
  const parts = pactParts(state);
  return parts && `${parts.who} ${parts.cause} ${parts.effect}`;
};
