import { beforeAll, describe, expect, it, vi } from 'vitest';
import { reasonsFor, remarkFor, warningFor, warningTurns } from '../../src/features/odds/bookmaker';
import { REMARKS } from '../../src/features/odds/remarks';
import { surpriseOf } from '../../src/features/odds/surprise';
import { inPlain, moveText, oddsView } from '../../src/features/odds/view';
import { quoteFor, quotesOf } from '../../src/game/odds';
import type { GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';
import { playWithOdds, seatOf } from './play';
import type { Played } from './play';

vi.setConfig({ testTimeout: 60_000 });

const MATCHES = 48;
let games: { played: Played; said: { turn: number; remark: string | null; session: GameSession }[] }[] = [];

beforeAll(async () => {
  games = [];
  for (let n = 0; n < MATCHES; n++) {
    const played = playWithOdds(seatOf(n));
    const said = played.at.flatMap(session => (session.game.turn > 1 ? [{ turn: session.game.turn - 1, remark: remarkFor(session), session }] : []));
    games.push({ played, said });
    if (n % 5 === 0) await new Promise(done => setTimeout(done));
  }
}, 600_000);

describe('Tobias Ebb', () => {
  it('has at least sixty remarks, all different, and none of them names a price, a stake or a real firm', () => {
    const all = Object.values(REMARKS).flat();
    expect(all.length).toBeGreaterThanOrEqual(60);
    expect(new Set(all).size).toBe(all.length);
    all.forEach(line => {
      expect(line.length, line).toBeLessThanOrEqual(150);
      expect(line, line).not.toMatch(/\b(place a bet|your bet|stake|wager|jackpot|pounds?|dollars?|euros?|kroner)\b/i);
    });
  });

  it('has something to say after every turn, and never says it twice in a match', () => {
    for (const { said } of games) {
      const lines = said.map(s => s.remark);
      lines.forEach(line => {
        expect(line).toBeTruthy();
        expect(line!).not.toMatch(/[{}]|undefined|null|NaN| {2}| [,.]/);
        expect(line![0]).toBe(line![0].toUpperCase());
      });
      expect(new Set(lines).size).toBe(lines.length);
    }
  });

  it('names what happened: the same turn has the same reason, and the words fit the event', () => {
    const named = games.flatMap(({ said }) => said).filter(({ session }) => {
      const [first] = reasonsFor(session);
      expect(reasonsFor(structuredClone(session))[0]).toEqual(first);
      return !['flat', 'adrift', 'opening', 'last'].includes(first.cause);
    });
    expect(named.length / games.flatMap(g => g.said).length).toBeGreaterThan(0.7);
    for (const { session } of named.slice(0, 200)) {
      const [{ cause, facts }] = reasonsFor(session);
      const turn = session.game.turn - 1;
      const events = session.game.log!.filter(e => e.turn === turn);
      if (cause === 'vote_lost') expect(events.some(e => e.kind === 'capture' && e.data.peaceful && e.data.previousOwner === session.game.playerFaction && e.actor === facts.x)).toBe(true);
      if (cause === 'claim_theirs') expect(events.some(e => e.kind === 'claim' && e.actor === facts.x)).toBe(true);
      if (/^(risen|fallen)/.test(cause)) expect(quoteFor(quotesOf(session).find(q => q.turn === facts.t)!, facts.x as FactionId).text).toBe(facts.was);
    }
  });

  it('says in one line where the player stands', () => {
    for (const { session } of games.flatMap(g => g.said).slice(0, 300)) {
      const view = oddsView(session)!;
      expect(view.turn).toBe(session.game.turn - 1);
      expect(moveText(view)).toMatch(/^(the opening price|as before|(shorter|longer), was (\d+-\d+|evens))$/);
      expect(inPlain(view.mine)).toMatch(/Shorter odds are better/);
    }
    expect(oddsView(games[0].played.session)).toBeNull();
  });
});

describe('a defeat that can be seen coming', () => {
  it('is told by the end of turn 12 to whoever plays badly, and never more than twice', () => {
    let late = 0;
    for (const { played } of games) {
      const told = warningTurns(played.session);
      expect(told.length).toBeLessThanOrEqual(2);
      told.forEach(turn => expect(turn).toBeGreaterThanOrEqual(10));
      if (played.bot === 'competent' || played.session.game.outcome!.turn <= 12) continue;
      late++;
      expect(told[0], `${played.player}, ${played.bot}`).toBeLessThanOrEqual(12);
    }
    expect(late).toBeGreaterThan(12);
  });

  it('says so plainly, once, with a way back that exists or the word that there is none', () => {
    let seen = 0;
    for (const { played, said } of games) {
      const turns = said.filter(({ session }) => warningFor(session)).map(s => s.turn);
      expect(turns).toEqual(warningTurns(played.session).filter(t => t < played.session.game.outcome!.turn));
      for (const { session } of said) {
        const warning = warningFor(session);
        if (!warning) continue;
        seen++;
        expect(warning.title).toMatch(/los/);
        expect(warning.text).toMatch(/One way back: |First stop |There is no way back to first place/);
        if (warning.zoneId) expect(session.game.zones[warning.zoneId].controller).not.toBe(session.game.playerFaction);
        expect(`${warning.title} ${warning.text}`).not.toMatch(/[{}]|undefined|NaN/);
      }
    }
    expect(seen).toBeGreaterThan(10);
  });
});

describe('the end of the match', () => {
  it('remembers a real surprise with its turn, and nothing else', () => {
    const found = games.flatMap(({ played: { session } }) => {
      const s = surpriseOf(session.game);
      if (!s) return [];
      const quote = quoteFor(quotesOf(session).find(q => q.turn === s.turn)!, s.faction);
      expect(quote).toEqual(s.odds);
      expect(s.kind === 'longshot').toBe(s.faction === session.game.outcome!.winner);
      return [s];
    });
    expect(found.length).toBeGreaterThan(3);
  });
});
