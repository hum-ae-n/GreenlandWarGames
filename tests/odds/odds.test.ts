import { beforeAll, describe, expect, it, vi } from 'vitest';
import { clockOf } from '../../src/game/ambitions';
import { fractionOf, oddsOf, quotesOf, stepOdds } from '../../src/game/odds';
import type { GameSession } from '../../src/game/session';
import { createSession } from '../../src/game/session';
import { MAJOR_POWERS } from '../../src/game/victory';
import { playWithOdds, seatOf } from './play';
import type { Played } from './play';

// Whole matches are played here, which is slow on a busy machine.
vi.setConfig({ testTimeout: 120_000 });

const MATCHES = 200;
const games: Played[] = [];

beforeAll(async () => {
  for (let n = 0; n < MATCHES; n++) {
    games.push(playWithOdds(seatOf(n)));
    // Lets the runner say that it is still alive.
    if (n % 5 === 0) await new Promise(done => setTimeout(done));
  }
}, 900_000);

const percentOf = (odds: { faction: string; percent: number }[], faction: string | null): number => odds.find(o => o.faction === faction)?.percent ?? 0;

describe('the slate', () => {
  it('is worked out from the match alone: the four add up to 100, reading changes nothing, and the same match gives the same odds', () => {
    for (const { at, odds } of games) at.forEach((session, turn) => {
      const row = odds[turn];
      expect(row.map(o => o.faction).sort()).toEqual([...MAJOR_POWERS].sort());
      expect(row.reduce((sum, o) => sum + o.percent, 0)).toBe(100);
      row.forEach(o => {
        expect(Number.isInteger(o.percent)).toBe(true);
        // Everybody can still win on the last evening.
        expect(o.percent).toBeGreaterThanOrEqual(1);
        expect(o.text).toBe(fractionOf(o.percent));
        expect(o.text).toMatch(/^(\d+-\d+|evens)$/);
      });
      expect([...row].sort((a, b) => b.percent - a.percent).map(o => o.percent)).toEqual(row.map(o => o.percent));
    });
    for (const { at } of games.slice(0, 12)) at.forEach(session => {
      const before = JSON.stringify(session);
      expect(oddsOf(session)).toEqual(oddsOf(JSON.parse(before) as GameSession));
      quotesOf(session);
      expect(JSON.stringify(session)).toBe(before);
    });
  });

  it('knows more than chance on turn 10, and a good deal more on turn 16', () => {
    // A match that is decided by then has its winner on top of the slate.
    const hits = (after: number): { all: number; open: number; n: number } => {
      const rows = games.filter(g => g.session.game.outcome!.winner).map(({ session, odds }) => {
        const o = session.game.outcome!;
        const open = o.turn > after;
        return { open, hit: !open || odds[after + 1][0].faction === o.winner };
      });
      const open = rows.filter(r => r.open);
      return { all: rows.filter(r => r.hit).length / rows.length, open: open.filter(r => r.hit).length / open.length, n: open.length };
    };
    const [ten, sixteen, nineteen] = [10, 16, 19].map(hits);
    if (process.env.ODDS) console.log(JSON.stringify({ ten, sixteen, nineteen }));
    expect(ten.open).toBeGreaterThan(0.35);
    // The last four turns turn many a match. Over 1,600 matches the favourite of turn 16 is right in 58%, those already decided included, and in
    // 53% of those still open. A model with twice as many facts, the purses among them, got to 54%. With 200 matches that swings by a few points.
    expect(sixteen.open).toBeGreaterThan(0.43);
    expect(sixteen.all).toBeGreaterThanOrEqual(0.49);
    expect(nineteen.open).toBeGreaterThan(0.58);
  });

  it('means what it says: of the powers it gives one in ten, about one in ten wins', () => {
    const rows = games.flatMap(({ session, odds }) => odds.flatMap(row => row.map(o => ({ percent: o.percent, won: o.faction === session.game.outcome!.winner }))));
    for (const [from, to] of [[1, 8], [8, 18], [18, 30], [30, 45], [45, 65]]) {
      const some = rows.filter(r => r.percent >= from && r.percent < to);
      const said = some.reduce((sum, r) => sum + r.percent, 0) / some.length;
      const were = (100 * some.filter(r => r.won).length) / some.length;
      expect(Math.abs(said - were), `${from}-${to}: said ${said.toFixed(1)}, was ${were.toFixed(1)}`).toBeLessThan(12);
    }
  });

  it('has whoever wins with the next turn on top', () => {
    let seen = 0;
    for (const { at, odds } of games) at.forEach((session, turn) => {
      const near = MAJOR_POWERS.filter(f => clockOf(session.game, f)?.left === 1);
      if (near.length === 0) return;
      seen++;
      expect(near).toContain(odds[turn][0].faction);
      expect(odds[turn][0].percent).toBeGreaterThan(odds[turn][1].percent);
    });
    expect(seen).toBeGreaterThan(10);
  });

  it('moves: hardly a turn passes without a change', () => {
    const turns = games.filter(g => g.bot === 'competent').flatMap(({ odds, player }) => odds.slice(3).map((row, i) => row && percentOf(row, player) !== percentOf(odds[i + 2], player)));
    expect(turns.filter(Boolean).length / turns.length).toBeGreaterThan(0.8);
  });
});

describe('what is kept', () => {
  const seat = seatOf(9);

  it('is a turn and four numbers, written while the turn is still being resolved', () => {
    const session = structuredClone(createSession(seat.player, 5));
    delete session.game.oddsHistory;
    session.game.phase = 'assessment';
    stepOdds(session);
    expect(session.game.oddsHistory).toHaveLength(1);
    const [line] = session.game.oddsHistory!;
    expect(Object.keys(line).sort()).toEqual(['percent', 'turn']);
    expect(line.percent).toHaveLength(4);
    expect(line.percent.reduce((a, b) => a + b, 0)).toBe(100);
    expect(line.turn).toBe(1);
  });

  it('is not needed: an older save gets a slate from its points, and a finished match has no odds', () => {
    const { at, session } = playWithOdds(seat);
    const old = structuredClone(at.at(-1)!);
    delete old.game.oddsHistory;
    const quotes = quotesOf(old);
    expect(quotes.map(q => q.turn)).toEqual(old.game.turnHistory!.map(h => h.turn));
    quotes.forEach(q => expect(q.odds.reduce((sum, o) => sum + o.percent, 0)).toBe(100));
    const { outcome } = session.game;
    expect(oddsOf(session)[0]).toEqual({ faction: outcome!.winner, percent: 100, text: 'won' });
    expect(quotesOf(session).every(q => q.turn < outcome!.turn)).toBe(true);
    const lines = session.game.oddsHistory?.length;
    stepOdds(session);
    expect(session.game.oddsHistory?.length).toBe(lines);
  });
});
