import { describe, expect, it, vi } from 'vitest';
import { gagFor, jokes } from '../../src/features/gags';
import type { Gag } from '../../src/features/gags';
import { EARNED, STANDING, namesFor } from '../../src/features/gags/threads';
import type { GameEvt } from '../../src/game/events';
import type { GameSession } from '../../src/game/session';
import type { FactionId } from '../../src/types/game';
import { playMatch } from '../engine/bots';

vi.setConfig({ testTimeout: 60_000 });

await jokes.load();

const POWERS: FactionId[] = ['usa', 'russia', 'china', 'eu'];
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const newsOf = ({ game }: GameSession): GameEvt[] => (game.log ?? []).filter(evt => evt.turn === game.turn - 1);
const threadOf = (gag: Gag | null): string | undefined => gag?.id.split(':')[0];

interface Told { turn: number; session: GameSession; gag: Gag | null }

const matches: Told[][] = POWERS.flatMap(faction => [3, 8, 14].map(seed => {
  const told: Told[] = [];
  playMatch(faction, seed, 'competent', {
    onTurn: session => { if (session.game.turn > 1) told.push({ turn: session.game.turn - 1, session, gag: gagFor(session, newsOf(session)) }); },
  });
  return told;
}));
const all = matches.flat();

describe('the running jokes', () => {
  it('are at least eight, each with three lines, and half of them wait for something to happen', () => {
    const threads = [...STANDING, ...EARNED];
    expect(threads.length).toBeGreaterThanOrEqual(8);
    expect(new Set(threads.map(t => t.id)).size).toBe(threads.length);
    threads.forEach(t => expect(t.lines.length, t.id).toBeGreaterThanOrEqual(3));
    expect(STANDING).toHaveLength(6);
    expect(EARNED.length * 2).toBeGreaterThanOrEqual(threads.length);
    expect(EARNED.every(t => t.starts)).toBe(true);
  });

  it('make every great power the butt', () => {
    expect(new Set(STANDING.map(t => t.butt))).toEqual(new Set(['usa', 'russia', 'china', 'eu', null]));
  });

  it('laugh at each great power about as often as at the others', () => {
    const lines = (id: FactionId): number => STANDING.filter(t => t.butt === id).reduce((sum, t) => sum + t.lines.flat().length, 0);
    const counts = POWERS.map(lines);
    expect(Math.max(...counts)).toBeLessThanOrEqual(2 * Math.min(...counts));
  });

  it('remember a treaty that somebody keeps renewing, by its name', () => {
    const renewal = EARNED.find(t => t.id === 'renewal')!;
    const event = { id: 'r', turn: 8, actor: 'usa', target: 'norway', scope: 'you', importance: 2, title: 'USA renews the Arctic Security Pact with Norway', text: '',
      kind: 'policy', data: { actionId: 'renew_treaty', accepted: true } } as GameEvt;
    const memory = renewal.starts!(event)!;
    expect(memory).toEqual({ turn: 8, who: 'usa', other: 'norway', paper: 'Arctic Security Pact' });
    renewal.lines.flat().forEach(line => expect(line(namesFor(memory, 'usa'))).toContain('Arctic Security Pact'));
    expect(renewal.starts!({ ...event, data: { actionId: 'propose_treaty', accepted: true } } as GameEvt)).toBeNull();
  });

  it('remember an ultimatum and an ultimatum that was paid, by the turn and by whoever sent it', () => {
    const threat = { id: 't', turn: 6, actor: 'russia', target: 'usa', scope: 'you', importance: 2, zoneId: 'alaska', kind: 'threat', title: 'Russia is massing next to Alaska Coast',
      text: 'Give in, refuse or call the bluff under Actions.', data: { by: 'russia', zoneId: 'alaska' } } as unknown as GameEvt;
    const home = { ...threat, id: 'h', turn: 7, kind: 'world', text: 'Its demand has been met. It owes you nothing.', data: { eventId: 'attack_called_off' } } as unknown as GameEvt;
    for (const [id, evt, other] of [['deadline', threat, home], ['receipt', home, threat]] as const) {
      const thread = EARNED.find(t => t.id === id)!;
      expect(thread.starts!(evt)).toEqual({ turn: evt.turn, who: 'russia', zoneId: 'alaska' });
      expect(thread.starts!(other)).toBeNull();
      thread.lines.flat().forEach(line => expect(line(namesFor(thread.starts!(evt)!, 'usa'))).toMatch(/turn [67]/));
    }
    // A threat from before there were ultimatums starts nothing.
    expect(EARNED.find(t => t.id === 'deadline')!.starts!({ ...threat, text: 'It may attack.' } as GameEvt)).toBeNull();
  });

  it('name the turn that started them in every line', () => {
    const names = namesFor({ turn: 37, who: 'usa', other: 'china', zoneId: 'kara' }, 'eu');
    EARNED.forEach(t => t.lines.flat().forEach(line => expect(line(names), t.id).toContain('turn 37')));
  });

  it('give the same line for the same turn, also from a save and after later orders', () => {
    all.forEach(({ session, gag }) => {
      expect(gagFor(copy(session), copy(newsOf(session)))).toEqual(gag);
      const later = copy(session);
      later.game.log!.push({ ...copy(newsOf(session)[0]), id: 'later', turn: later.game.turn });
      expect(gagFor(later, newsOf(session))).toEqual(gag);
    });
  });

  it('never repeat a line in a match, and no thread speaks twice in a row', () => {
    matches.forEach(told => {
      const said = told.flatMap(({ gag }) => (gag ? [gag] : []));
      expect(new Set(said.map(g => g.id)).size).toBe(said.length);
      expect(new Set(said.map(g => g.text)).size).toBe(said.length);
      told.slice(1).forEach(({ gag }, i) => { if (gag) expect(threadOf(gag)).not.toBe(threadOf(told[i].gag)); });
    });
  });

  it('tell most turns something, and often about what happened in the match', () => {
    const said = all.filter(t => t.gag);
    expect(said.length).toBeGreaterThan(all.length * 0.55);
    expect(said.filter(t => EARNED.some(e => e.id === threadOf(t.gag))).length).toBeGreaterThan(said.length * 0.3);
    // Nothing left unfilled, and every sentence starts like one.
    said.forEach(({ gag }) => expect(gag!.text).not.toMatch(/undefined|null|\. [a-z]|^[a-z]/));
  });

  it('refer only to turns that are over', () => {
    all.forEach(({ gag, turn }) => {
      for (const [, n] of gag?.text.matchAll(/turn (\d+)/g) ?? []) expect(Number(n)).toBeLessThanOrEqual(turn);
    });
  });
});

describe('the emergency session', () => {
  /** The same match on every evening from turn 11 on, with a first session on turn 11 and more on 13 and 14. */
  const evenings = (me: FactionId, seed: number): (Gag | null)[] => {
    const { session } = all.find(t => t.turn === 10 && t.session.game.playerFaction === me)!;
    const meeting = (turn: number): GameEvt => ({ id: `s${turn}`, turn, kind: 'world', actor: 'russia', target: 'china', scope: 'rival', importance: 1,
      title: '', text: '', data: { eventId: 'emergency_session' } });
    return Array.from({ length: 9 }, (_, i) => {
      const { game } = copy(session);
      const turn = 11 + i;
      game.turn = turn + 1;
      game.rng!.seed = seed;
      game.turnHistory = [...game.turnHistory!, { ...copy(game.turnHistory!.at(-1)!), turn, player: { ...game.turnHistory!.at(-1)!.player, legitimacy: 60 } }];
      game.log = [...game.log!.filter(e => e.kind !== 'world' || e.data.eventId !== 'emergency_session'), ...[11, 13, 14].filter(t => t <= turn).map(meeting)];
      return gagFor({ ...session, game }, []);
    });
  };

  it('starts a joke that comes back every third turn, and only for the first of them', () => {
    for (const me of POWERS) for (const seed of [4, 21]) {
      const told = evenings(me, seed);
      expect(told.map(g => threadOf(g) === 'session')).toEqual([true, false, false, true, false, false, true, false, false]);
      const lines = told.filter(g => threadOf(g) === 'session').map(g => g!.text);
      expect(new Set(lines).size).toBe(3);
      lines.forEach(line => expect(line).toContain('turn 11'));
    }
  });
});

describe('on a turn with bad news for the player', () => {
  const lost = (session: GameSession, by: FactionId): GameEvt => ({
    id: 'lost', turn: session.game.turn - 1, actor: by, scope: 'rival', importance: 3, title: '', text: '', kind: 'capture', zoneId: 'kara',
    data: { previousOwner: session.game.playerFaction },
  });

  it('say nothing, or talk about the trouble of a power that did not cause it', () => {
    let silent = 0;
    all.forEach(({ session, gag }) => {
      const me = session.game.playerFaction;
      const by = POWERS.find(f => f !== me)!;
      const bad = gagFor(session, [...newsOf(session), lost(session, by)]);
      if (!bad) { silent++; return; }
      const thread = [...STANDING, ...EARNED].find(t => t.id === threadOf(bad))!;
      if (!thread.onWho) expect([me, by, null]).not.toContain(thread.butt);
      expect(bad.text).not.toMatch(/your government/i);
      expect(gag).not.toBeUndefined();
    });
    expect(silent).toBeGreaterThan(0);
  });
});

describe('what the player cannot know', () => {
  it('starts no joke', () => {
    const { session } = all.find(t => t.turn === 4 && t.session.game.playerFaction === 'usa')!;
    const steps = EARNED.find(t => t.id === 'steps')!;
    const hidden = { id: 'h', turn: 2, actor: 'russia', scope: 'rival', importance: 1, title: '', text: '', kind: 'policy', zoneId: 'kara',
      data: { actionId: 'resource_extraction', accepted: true } } as GameEvt;
    expect(steps.starts!(hidden)).not.toBeNull();
    for (let seed = 0; seed < 36; seed++) {
      const game = { ...copy(session.game), log: [hidden] };
      game.rng!.seed = seed;
      expect(threadOf(gagFor({ ...session, game }, []))).not.toBe('steps');
      game.log = [{ ...hidden, seen: true }];
      const told = gagFor({ ...session, game }, []);
      if (threadOf(told) === 'steps') ['Russia', 'Kara Sea', 'turn 2'].forEach(name => expect(told!.text).toContain(name));
    }
  });
});
