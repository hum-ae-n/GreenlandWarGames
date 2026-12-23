/* eslint-disable @typescript-eslint/no-unused-vars -- first version of the interface: its owner fills it in and removes this line */
// Stories in chapters that remember what the player chose, and treaty proposals that wait for the player's answer.
// Interfaces: docs/v3/CONTRACTS.md, section 7.
import type { FactionId, GameState } from '../types/game';

/** Brings in the chapters that are due. Called by resolveTurn right after offerOpportunities. */
export const stepStories = (_state: GameState): void => undefined;

/**
 * Puts a rival's treaty proposal to the player as an offer, paid for like any other order of the rival.
 * False when it cannot be asked now; the caller then settles it with the dice as before.
 */
export const askPlayer = (_state: GameState, _from: FactionId): boolean => false;
