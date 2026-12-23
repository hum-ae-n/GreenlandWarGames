/* eslint-disable @typescript-eslint/no-unused-vars -- first version of the interface: its owner fills it in and removes this line */
// Three acts and the pact against whoever leads. Interfaces: docs/v3/CONTRACTS.md, section 7. May import types and rules.ts only,
// because support.ts, flashpoints.ts and grandProjects.ts read it.
import type { FactionId, GameState } from '../types/game';

export type ActNumber = 1 | 2 | 3;

/** First turn of each act. */
export const ACT_STARTS: Record<ActNumber, number> = { 1: 1, 2: 7, 3: 15 };

export const actOf = (turn: number): ActNumber => (turn >= ACT_STARTS[3] ? 3 : turn >= ACT_STARTS[2] ? 2 : 1);

/** Great powers that have joined against the leader. Stored in the match. */
export interface Pact {
  against: FactionId;
  members: FactionId[];
  startedTurn: number;
}

declare module '../types/game' {
  interface GameState {
    pact?: Pact;
  }
}

/** Opens the act that begins with the coming turn, and forms or dissolves the pact. Called by resolveTurn before the turn moves on. */
export const stepActs = (_state: GameState): void => undefined;

/** True when the next stage of a grand project takes no action point from this power this turn. */
export const stageIsFree = (_state: GameState, _faction: FactionId): boolean => false;

/** Multiplies the victory points of a contest that opens now. */
export const contestFactor = (_state: GameState): number => 1;

/** Added to what one order brings a campaign of `by` against `holder`. */
export const pactBonus = (_state: GameState, _by: FactionId, _holder: FactionId): number => 0;
