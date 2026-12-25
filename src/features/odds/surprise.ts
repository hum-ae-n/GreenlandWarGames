// What the slate got wrong, for the end of the match. Pure: the finished match goes in.
import { quoteFor, slateOf } from '../../game/odds';
import type { Odds } from '../../game/odds';
import type { FactionId, GameState } from '../../types/game';

export interface Surprise {
  /** The winner was once a long shot, or somebody else was as good as home. */
  kind: 'longshot' | 'favourite';
  faction: FactionId;
  /** The turn after which the slate said so. */
  turn: number;
  odds: Odds;
}

/** In percent: a winner who was once this unlikely, and a loser who was once this certain. Before `fromTurn` nobody is a favourite. */
const LIMIT = { longshot: 11, favourite: 48, fromTurn: 6 } as const;

/** The biggest surprise of a finished match, or null when it went as the slate said, or when nobody won. */
export const surpriseOf = (game: GameState): Surprise | null => {
  const winner = game.outcome?.winner;
  if (!winner) return null;
  // Only what really stood on the slate. A match from an older save has none, and nobody quotes a man who was not asked.
  const written = (game.oddsHistory ?? []).map(line => line.turn);
  const quotes = slateOf(game).filter(q => written.includes(q.turn));
  if (quotes.length === 0) return null;
  const low = quotes.map(q => ({ turn: q.turn, odds: quoteFor(q, winner) })).reduce((a, b) => (b.odds.percent < a.odds.percent ? b : a));
  if (low.odds.percent <= LIMIT.longshot) return { kind: 'longshot', faction: winner, ...low };
  const others = quotes.filter(q => q.turn >= LIMIT.fromTurn).flatMap(q => q.odds.filter(o => o.faction !== winner).map(odds => ({ turn: q.turn, odds })));
  if (others.length === 0) return null;
  const high = others.reduce((a, b) => (b.odds.percent > a.odds.percent ? b : a));
  return high.odds.percent >= LIMIT.favourite ? { kind: 'favourite', faction: high.odds.faction, ...high } : null;
};
