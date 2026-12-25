// Whole matches, and what the slate said at the beginning of every turn.
import type { DifficultyId } from '../../src/game/difficulty';
import { MAJOR_POWERS } from '../../src/game/victory';
import { oddsOf } from '../../src/game/odds';
import type { Odds } from '../../src/game/odds';
import type { GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';
import type { BotName } from '../engine/bots';

const LEVELS: readonly DifficultyId[] = ['observer', 'diplomat', 'commander'];
const BOTS: readonly BotName[] = ['passive', 'claimer', 'competent', 'competent'];

export interface Played {
  player: FactionId;
  bot: BotName;
  session: GameSession;
  /** The session at the beginning of each turn, by turn. */
  at: GameSession[];
  /** What oddsOf said then. */
  odds: Odds[][];
}

export interface Seat { player: FactionId; seed: number; bot: BotName; difficulty: DifficultyId }

/** Every power, level and kind of player in turn. */
export const seatOf = (n: number): Seat => ({
  player: MAJOR_POWERS[n % 4], seed: 90_001 + n * 131, bot: BOTS[Math.floor(n / 4) % 4], difficulty: LEVELS[Math.floor(n / 16) % 3],
});

export const playWithOdds = ({ player, seed, bot, difficulty }: Seat): Played => {
  const at: GameSession[] = [];
  const odds: Odds[][] = [];
  const { session } = playMatch(player, seed, bot, { difficulty, onTurn: s => {
    const { game } = s;
    at[game.turn] = s;
    odds[game.turn] = oddsOf(s);
    // resolveTurn writes the slate. Where it does not, the match gets it here, so that the end of it knows what was said.
    if (game.turn > 1 && !game.oddsHistory?.some(line => line.turn === game.turn - 1))
      (game.oddsHistory ??= []).push({ turn: game.turn - 1, percent: MAJOR_POWERS.map(f => odds[game.turn].find(o => o.faction === f)!.percent) });
  } });
  return { player, bot, session, at, odds };
};
