// The player's odds in one line: what the slate says, and which way it went. Small enough for the first turn.
import { quoteFor, quotesOf } from '../../game/odds';
import type { Odds, Quote } from '../../game/odds';
import type { GameSession } from '../../game/session';
import type { FactionId } from '../../types/game';

/** Shorter odds are better ones. */
export type Move = 'shorter' | 'longer' | 'same' | 'first';

export interface OddsView {
  /** The finished turn the slate is from. */
  turn: number;
  mine: Odds;
  /** The fraction the turn before. */
  was: string | null;
  move: Move;
}

/** Two chances with the same fraction are the same odds, whatever the percent behind them. */
export const moveBetween = (before: Odds | undefined, now: Odds): Move =>
  (!before ? 'first' : before.text === now.text ? 'same' : before.percent < now.percent ? 'shorter' : 'longer');

/** This power now and a turn before. */
export const lastMove = (quotes: Quote[], faction: FactionId): { now: Odds; before?: Odds; move: Move } | null => {
  const last = quotes[quotes.length - 1];
  if (!last) return null;
  const now = quoteFor(last, faction);
  const previous = quotes[quotes.length - 2];
  const before = previous && previous.turn === last.turn - 1 ? quoteFor(previous, faction) : undefined;
  return { now, ...(before ? { before } : {}), move: moveBetween(before, now) };
};

/** Null before the first turn is over, and after the match. */
export const oddsView = (session: GameSession): OddsView | null => {
  const { game } = session;
  if (game.outcome) return null;
  const quotes = quotesOf(session);
  const last = lastMove(quotes, game.playerFaction);
  return last && { turn: quotes[quotes.length - 1].turn, mine: last.now, was: last.before?.text ?? null, move: last.move };
};

/** "shorter than 5-1", for whoever reads the line and for whoever hears it. */
export const moveText = ({ move, was }: Pick<OddsView, 'move' | 'was'>): string => {
  switch (move) {
    case 'first': return 'the opening price';
    case 'same': return 'as before';
    default: return `${move}, was ${was}`;
  }
};

/** For the tooltip: what a fraction means. */
export const inPlain = ({ percent }: Odds): string => `${percent === 50 ? 'An even chance' : `About ${percent} in 100`}. Shorter odds are better.`;
