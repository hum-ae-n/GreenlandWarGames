import type { GameSession } from '../../src/game/session';
import { settleMatch } from '../../src/game/victory';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

export const PLAYED_AT = Date.UTC(2026, 4, 31, 18);
export const MAJOR: FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** Whole matches of every power, played by all three bots. Lets the test runner breathe in between. */
export const playMany = async (count: number): Promise<GameSession[]> => {
  const out: GameSession[] = [];
  for (let i = 0; i < count; i++) {
    const bot = i % 10 === 9 ? 'passive' : i % 10 === 4 ? 'claimer' : 'competent';
    out.push(playMatch(MAJOR[i % 4], 1000 + i * 37, bot).session);
    await new Promise(resolve => { setTimeout(resolve, 0); });
  }
  return out;
};

/** Plays to a turn, then lets the government fall. The match ends before that turn is written down. */
export const collapseAt = (faction: FactionId, turn: number, seed: number): GameSession => {
  const session = structuredClone(playMatch(faction, seed, 'competent', { untilTurn: turn }).session);
  session.game.factions[faction].resources.legitimacy = 0;
  settleMatch(session.game);
  return session;
};
