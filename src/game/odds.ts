// The odds of the four great powers, as the bookmaker in Nuuk writes them on his slate. Interfaces: docs/v3/CONTRACTS.md, section 10.
// Everything in here is on the board for anybody to see: points, campaigns, clocks, declared goals and what the player has been doing.
// What a rival has in mind, its purse and the dice are left out, so the odds give nothing away.
import type { FactionId, GameState } from '../types/game';
import { ZONES } from '../data/zones';
import { ambitionOf, clockOf } from './ambitions';
import type { EventKind } from './events';
import { eventsThisTurn } from './history';
import { landmarkStake } from './landmarks';
import { RULES } from './rules';
import type { GameSession } from './session';
import { earliestVote, openCampaigns } from './support';
import { MAJOR_POWERS, progressTo } from './victory';

export interface Odds {
  faction: FactionId;
  /** Chance of winning in percent. The four add up to 100. */
  percent: number;
  /** "7-2", "evens", "1-6". */
  text: string;
}

/** What was on the slate when a turn was over. The numbers are in the order of MAJOR_POWERS. */
export interface OddsLine { turn: number; percent: number[] }

declare module '../types/game' {
  interface GameState {
    /** One line for each finished turn. Missing in matches from before round 8, see quotesOf. */
    oddsHistory?: OddsLine[];
  }
}

/** Fitted to 1,600 matches played by the scripted players on all three levels. All of it is on a logarithmic scale: 0.7 doubles a chance. */
const WEIGHT = {
  /**
   * For each hundred points above the average, divided by the turns that are left. Early on they say next to nothing, because everybody goes
   * for whoever leads. At the end they are nearly all that counts.
   */
  points: 2,
  /** For each hundred points that zones about to vote would bring or cost, by how far the campaigns are. */
  campaigns: 1,
  /** A clock of an early win, on its last turn and before. Whoever hears one ticking has already done the hard part. */
  lastTurn: 1.5,
  clock: 1.5,
  /** A declared goal that can still be reached, by how far it has come. Next to nothing: everybody declares, and rivals answer. */
  progress: 0.15,
  /** What the player does with a turn: hardly anything, or a full day's work. Nobody has ever won this by looking out of the window. */
  idle: 6,
  busy: 2,
} as const;

/** Orders a turn: this many are a day's work, and this many more are a busy one. */
const ORDERS = { enough: 2, busy: 3, turns: 3 } as const;
/** By this turn it shows who is working. */
const SETTLED = 6;
/** Whoever wins with the end of the next turn is ahead of all others by at least this much. */
const FAVOURITE = 0.25;

/** The fractions that a bookmaker would write, each with the chance that it stands for. Nothing in between is ever used. */
const SLATE: readonly (readonly [percent: number, text: string])[] = [
  [98, '1-50'], [95, '1-20'], [91, '1-10'], [86, '1-6'], [80, '1-4'], [75, '1-3'], [71, '2-5'], [67, '1-2'], [60, '4-6'], [55, '4-5'],
  [50, 'evens'], [45, '5-4'], [40, '6-4'], [36, '7-4'], [33, '2-1'], [29, '5-2'], [25, '3-1'], [22, '7-2'], [20, '4-1'], [17, '5-1'],
  [14, '6-1'], [11, '8-1'], [9, '10-1'], [8, '12-1'], [7, '14-1'], [6, '16-1'], [5, '20-1'], [4, '25-1'], [3, '33-1'], [2, '50-1'], [1, '100-1'],
];

export const fractionOf = (percent: number): string =>
  percent >= 100 ? 'won' : percent <= 0 ? 'lost'
    : SLATE.reduce((best, row) => (Math.abs(row[0] - percent) < Math.abs(best[0] - percent) ? row : best))[1];

/** What the odds need to know about one power. */
interface Form {
  points: number;
  campaigns: number;
  /** Turns left on its clock, 0 without one. */
  clock: number;
  /** 0-1, or null without a declared goal that can still be reached. */
  goal: number | null;
  /** Orders of the player in a turn. Null for the rivals, who never sleep. */
  orders: number | null;
}

const share = (n: number): number => Math.max(0, Math.min(1, n));

/** Whole percent that add up to 100. Nobody has none as long as the match goes on. */
const wholePercents = (chances: number[]): number[] => {
  const spare = 100 - chances.length;
  const exact = chances.map(p => 1 + p * spare);
  const whole = exact.map(Math.floor);
  const byRest = exact.map((n, i) => ({ i, rest: n - whole[i] })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (let left = 100 - whole.reduce((a, b) => a + b, 0), k = 0; left > 0; left--, k++) whole[byRest[k].i]++;
  return whole;
};

/** `done` turns are over. */
const chancesOf = (forms: Form[], done: number): number[] => {
  const left = Math.max(1, RULES.maxTurns - done);
  const mean = forms.reduce((sum, f) => sum + f.points, 0) / forms.length;
  const seen = share(done / SETTLED);
  const scores = forms.map(({ points, campaigns, clock, goal, orders }) => {
    const ahead = (points - mean) / 100;
    return (WEIGHT.points * ahead) / left
      + (WEIGHT.campaigns * campaigns) / 100 / Math.sqrt(left)
      + (clock === 1 ? WEIGHT.lastTurn : clock > 1 ? WEIGHT.clock : 0)
      + WEIGHT.progress * (goal ?? 0)
      + (orders === null ? 0 : seen * (WEIGHT.busy * share((orders - ORDERS.enough) / ORDERS.busy) - WEIGHT.idle * (1 - share(orders / ORDERS.enough))));
  });
  // One turn from a win is ahead of everything. Where two are, the judge looks at the player first.
  const next = forms.findIndex(f => f.clock === 1);
  if (next >= 0) scores[next] = Math.max(scores[next], FAVOURITE + Math.max(...scores.filter((_, i) => i !== next)));
  const top = Math.max(...scores);
  const raw = scores.map(s => Math.exp(s - top));
  const sum = raw.reduce((a, b) => a + b, 0);
  const whole = wholePercents(raw.map(n => n / sum));
  // Rounding must not make it a tie.
  if (next >= 0) whole.forEach((n, i) => { if (i !== next && n >= whole[next]) { whole[i]--; whole[next]++; } });
  return whole;
};

// ---------------------------------------------------------------- reading the match

const DEEDS: readonly EventKind[] = ['support', 'claim', 'policy', 'deal', 'project', 'zone_action', 'build', 'space'];

/** Turns that are over. While a turn is being resolved it counts, because its points have been counted. */
const turnsDone = (state: GameState): number => (state.phase === 'assessment' ? state.turn : state.turn - 1);

/** What a zone adds to the points of this power, as pointParts in victory.ts counts it. */
const zoneWorth = (state: GameState, zoneId: string, faction: FactionId): number => {
  const { resources: r, type } = state.zones[zoneId];
  return 10 + r.shipping * 2 + (r.oil + r.gas) * 1.5 + (type === 'chokepoint' ? 20 : 0) + (ZONES[zoneId]?.controller !== faction ? RULES.expansionPoints : 0)
    + landmarkStake(state, zoneId);
};

/** What the open campaigns would bring this power, and what they would cost it, by how far each has come. */
const campaignsFor = (state: GameState, faction: FactionId): number => openCampaigns(state)
  .filter(c => (c.by === faction || c.against === faction) && state.zones[c.zoneId]?.controller === c.against && earliestVote(state, c) <= RULES.maxTurns)
  .reduce((sum, c) => sum + (c.support / 100) * zoneWorth(state, c.zoneId, faction) * (c.by === faction ? 1 : -1), 0);

/** The player's orders of the last turns that are over: how many, and in how many turns. */
const deedsOf = (state: GameState, done: number): { orders: number; turns: number } => {
  const me = state.playerFaction;
  const events = state.phase === 'assessment' ? [...(state.log ?? []).filter(e => e.turn < state.turn), ...eventsThisTurn(state)] : state.log ?? [];
  // A short match begins late, and nobody was idle before it began.
  const turns = Math.max(1, Math.min(ORDERS.turns, done, done - (events[0]?.turn ?? done) + 1));
  return { turns, orders: events.filter(e => e.actor === me && e.turn <= done && e.turn > done - turns && DEEDS.includes(e.kind)).length };
};

/** The same for whoever has to explain long odds. */
export const lateDeeds = ({ game }: GameSession): { orders: number; turns: number } => deedsOf(game, turnsDone(game));

const percentNow = (session: GameSession): number[] => {
  const { game } = session;
  if (game.outcome) return MAJOR_POWERS.map(f => (game.outcome!.winner === f ? 100 : 0));
  const done = turnsDone(game);
  const { orders, turns } = deedsOf(game, done);
  return chancesOf(MAJOR_POWERS.map((f): Form => {
    const said = ambitionOf(game, f);
    const goal = said && progressTo(session, f, said.id);
    return {
      points: game.factions[f].victoryPoints, campaigns: campaignsFor(game, f), clock: clockOf(game, f)?.left ?? 0,
      goal: goal?.reachable ? goal.progress / 100 : null,
      orders: f === game.playerFaction && done > 0 ? orders / turns : null,
    };
  }), done);
};

const listed = (percent: number[]): Odds[] =>
  MAJOR_POWERS.map((faction, i) => ({ faction, percent: percent[i], text: fractionOf(percent[i]) })).sort((a, b) => b.percent - a.percent);

/** All four great powers, the favourite first. Pure and free of dice. When nobody has won a match that is over, nobody has a chance. */
export const oddsOf = (session: GameSession): Odds[] => listed(percentNow(session));

/** Called by resolveTurn right before recordTurn. Writes one line into `oddsHistory`: the turn and four numbers. A decided match has no odds. */
export const stepOdds = (session: GameSession): void => {
  const { game } = session;
  if (game.outcome) return;
  (game.oddsHistory ??= []).push({ turn: game.turn, percent: percentNow(session) });
};

/** The slate after one turn. */
export interface Quote { turn: number; odds: Odds[] }

/** One quote for each finished turn. What nobody wrote down, in a match from an older save, is worked out from the points alone. */
const quotesIn = (game: GameState, newest?: () => number[]): Quote[] => {
  const written = new Map((game.oddsHistory ?? []).map(line => [line.turn, line.percent]));
  // The final turn of a finished match has no odds: by then it is a result.
  const rows = (game.turnHistory ?? []).filter(row => !game.outcome || row.turn < game.outcome.turn);
  return rows.map(({ turn, points }, i): Quote => ({
    turn,
    odds: listed(written.get(turn) ?? (newest && i === rows.length - 1 && turn === game.turn - 1 ? newest()
      : chancesOf(MAJOR_POWERS.map(f => ({ points: points[f] ?? 0, campaigns: 0, clock: 0, goal: null, orders: null })), turn))),
  }));
};

/** The slate after every finished turn, the first one first. */
export const quotesOf = (session: GameSession): Quote[] => quotesIn(session.game, session.game.outcome ? undefined : () => percentNow(session));

/** The same for a match that is over, for the epilogue and the film. */
export const slateOf = (game: GameState): Quote[] => quotesIn(game);

export const quoteFor = (quote: Quote, faction: FactionId): Odds => quote.odds.find(o => o.faction === faction)!;
