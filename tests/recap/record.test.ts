import { beforeAll, describe, expect, it } from 'vitest';
import { ZONES } from '../../src/data/zones';
import type { GameSession } from '../../src/game/session';
import { AWARD_KINDS } from '../../src/features/recap/awards';
import { buildRecord } from '../../src/features/recap/build';
import { ZONE_ORDER, isRecord, ownersAt } from '../../src/features/recap/record';
import type { MatchRecord } from '../../src/features/recap/record';
import { playMatch } from '../engine/bots';
import { PLAYED_AT, collapseAt, playMany } from './matches';
import { PROOFS } from './proof';

const MATCHES = 200;
let games: { session: GameSession; record: MatchRecord }[] = [];

beforeAll(async () => {
  games = (await playMany(MATCHES)).map(session => ({ session, record: buildRecord(session, PLAYED_AT)! }));
}, 600_000);

const without = <T extends object>(value: T, change: (copy: T) => void): T => {
  const copy = structuredClone(value);
  change(copy);
  return copy;
};

describe('the record of a match', () => {
  it('keeps the order of the zones for ever', () => {
    // Saved matches depend on this list. A new zone goes at the end; nothing else may change.
    expect(ZONE_ORDER.slice(0, 26).join()).toBe(
      'north_pole,lomonosov_ridge,murmansk,kara,laptev,east_siberian,chukchi_ru,nsr_west,nsr_east,alaska,beaufort_us,bering_us,beaufort_ca,'
      + 'canadian_archipelago,nwp_west,nwp_east,greenland_north,greenland_south,greenland_east,svalbard,barents_no,norwegian_sea,giuk_gap,'
      + 'fram_strait,high_arctic_west,high_arctic_east');
    expect([...ZONE_ORDER].sort()).toEqual(Object.keys(ZONES).sort());
  });

  it('is whole, valid and under 8 KB, also after a round trip through JSON', () => {
    for (const { record } of games) {
      const text = JSON.stringify(record);
      expect(text.length).toBeLessThan(8000);
      expect(isRecord(JSON.parse(text))).toBe(true);
      expect(record.turns.map(t => t.turn)).toEqual(Array.from({ length: record.outcome.turn + 1 }, (_, i) => i));
    }
  });

  it('has the owners and points of every turn', () => {
    for (const { session: { game }, record } of games) {
      expect(ownersAt(record, 0)).toEqual(Object.fromEntries(ZONE_ORDER.map(id => [id, ZONES[id].controller])));
      game.turnHistory!.forEach(row => {
        const index = record.turns.findIndex(t => t.turn === row.turn);
        expect(ownersAt(record, index)).toEqual(row.owners);
        expect(record.turns[index].points.russia).toBe(row.points.russia);
      });
      const end = ownersAt(record, record.turns.length - 1);
      Object.values(game.zones).forEach(z => expect(end[z.id]).toBe(z.controller));
    }
  });

  it('puts the winner first', () => {
    for (const { record } of games) if (record.outcome.winner) expect(record.table[0].faction).toBe(record.outcome.winner);
    // A government that falls while it leads on points leaves the win to somebody with fewer.
    const record = Array.from({ length: 20 }, (_, seed) => buildRecord(collapseAt('russia', seed + 1, 5), PLAYED_AT)!)
      .find(({ table }) => Math.max(...table.map(r => r.points)) > table[0].points)!;
    expect(record.outcome.type).toBe('regime_collapse');
    expect(record.table[0].faction).toBe(record.outcome.winner);
    expect(isRecord(record)).toBe(true);
  }, 60_000);

  it('is the same for the same match and time, and leaves the match alone', () => {
    for (const { session, record } of games.slice(0, 20)) {
      const before = JSON.stringify(session);
      expect(buildRecord(structuredClone(session), PLAYED_AT)).toEqual(record);
      expect(JSON.stringify(session)).toBe(before);
      expect(buildRecord(session, PLAYED_AT + 1)!.id).not.toBe(record.id);
    }
  });

  it('is null while the match goes on', () => {
    expect(buildRecord(playMatch('usa', 3, 'competent', { untilTurn: 3 }).session, PLAYED_AT)).toBeNull();
  });

  it('copes with old saves and very short matches', () => {
    const { session } = games[0];
    const old = [
      without(session, s => { delete s.game.turnHistory; }),
      without(session, s => { delete s.game.turnHistory; delete s.game.log; delete s.game.rng; }),
      without(session, s => { s.game.turnHistory = s.game.turnHistory!.filter(t => t.turn > 9 && t.turn % 2 === 0); }),
      without(session, s => { s.game.log = s.game.log!.filter(e => e.turn > 8); }),
      collapseAt('eu', 1, 4), collapseAt('eu', 2, 9),
    ];
    old.forEach(s => {
      const record = buildRecord(s, PLAYED_AT)!;
      expect(isRecord(record)).toBe(true);
      expect(record.turns.length).toBeGreaterThanOrEqual(2);
      expect(record.awards.length).toBeGreaterThanOrEqual(3);
      expect(record.turns[record.turns.length - 1].turn).toBe(record.outcome.turn);
    });
  });
});

describe('awards', () => {
  it('are three to five, each of its own kind', () => {
    for (const { record } of games) {
      expect(record.awards.length).toBeGreaterThanOrEqual(3);
      expect(record.awards.length).toBeLessThanOrEqual(5);
      expect(new Set(record.awards.map(a => a.id)).size).toBe(record.awards.length);
    }
  });

  it('say only what happened', () => {
    expect(Object.keys(PROOFS).sort()).toEqual(Object.keys(AWARD_KINDS).sort());
    const wrong = games.flatMap(({ session, record }) =>
      record.awards.filter(a => !PROOFS[a.id](a, session.game, record)).map(a => `${record.id} ${a.id}: ${a.text}`));
    expect(wrong).toEqual([]);
  });

  it('name at least three powers in most matches, and use many kinds', () => {
    const spread = games.filter(({ record }) => new Set(record.awards.map(a => a.faction)).size >= 3).length;
    expect(spread / games.length).toBeGreaterThan(0.9);
    expect(Object.keys(AWARD_KINDS).length).toBeGreaterThanOrEqual(15);
    expect(new Set(games.flatMap(({ record }) => record.awards.map(a => a.id))).size).toBeGreaterThanOrEqual(15);
  });
});

describe('the turning point', () => {
  it('is a turn of the match whose sentence agrees with the points', () => {
    const lead = (record: MatchRecord, i: number, faction: 'usa' | 'russia' | 'china' | 'eu'): number => {
      const { points } = record.turns[i];
      return points[faction]! - Math.max(...(['usa', 'russia', 'china', 'eu'] as const).filter(f => f !== faction).map(f => points[f]!));
    };
    expect(games.filter(g => g.record.turningPoint).length / games.length).toBeGreaterThan(0.9);
    let checked = 0;
    for (const { record } of games) {
      const point = record.turningPoint;
      if (!point) continue;
      const i = record.turns.findIndex(t => t.turn === point.turn);
      expect(i).toBeGreaterThan(0);
      const winner = record.table[0].faction as 'usa';
      const said = / took the lead by (\d+)/.exec(point.text);
      if (said) {
        checked++;
        expect(lead(record, i, winner)).toBe(Number(said[1]));
        expect(lead(record, i - 1, winner)).toBeLessThanOrEqual(0);
      }
      const clear = / pulled (\d+) points? further clear/.exec(point.text);
      if (clear) expect(lead(record, i, winner) - lead(record, i - 1, winner)).toBe(Number(clear[1]));
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('isRecord', () => {
  it('refuses damaged input and never throws', () => {
    const { record } = games[0];
    const bad: unknown[] = [
      null, undefined, 1, 'x', [], {}, [record], JSON.stringify(record),
      ...Object.keys(record).filter(k => k !== 'daily' && k !== 'ladderRank' && k !== 'startYear').map(k => without(record, r => { delete (r as unknown as Record<string, unknown>)[k]; })),
      ...Object.keys(record).map(k => ({ ...record, [k]: { a: 1 } })),
      { ...record, v: 2 }, { ...record, extra: 1 }, { ...record, id: '' }, { ...record, id: 'x'.repeat(200) },
      { ...record, playedAt: NaN }, { ...record, playedAt: -1 }, { ...record, seed: 1.5 }, { ...record, seed: 2 ** 40 },
      { ...record, faction: 'atlantis' }, { ...record, faction: 'norway' }, { ...record, difficulty: 'easy' },
      { ...record, modifiers: Array(99).fill('thaw') }, { ...record, modifiers: ['<b>'] },
      { ...record, daily: '2026-02-31' }, { ...record, daily: 'today' }, { ...record, ladderRank: 0 },
      without(record, r => { r.outcome.winner = 'norway'; }), without(record, r => { r.outcome.margin = Infinity; }),
      without(record, r => { r.outcome.result = r.outcome.result === 'victory' ? 'defeat' : 'victory'; }),
      without(record, r => { r.table.reverse(); }), without(record, r => { r.table.pop(); }), without(record, r => { r.table[1] = r.table[0]; }),
      without(record, r => { r.turns = [r.turns[0]]; }), without(record, r => { r.turns.pop(); }), without(record, r => { r.turns.reverse(); }),
      without(record, r => { r.turns = Array(500).fill(r.turns[1]); }),
      without(record, r => { r.turns[1].owners = r.turns[1].owners.slice(1); }), without(record, r => { r.turns[1].owners = `x${r.turns[1].owners.slice(1)}`; }),
      without(record, r => { r.turns[1].points.usa = NaN; }), without(record, r => { (r.turns[1].points as Record<string, number>).mars = 1; }),
      without(record, r => { r.turns[1].ice = 140; }), without(record, r => { r.turns[1].notes = ['a', 'b', 'c']; }),
      without(record, r => { r.turns[1].notes = ['a'.repeat(5000)]; }),
      without(record, r => { r.awards = Array(9).fill(r.awards[0]); }), without(record, r => { r.awards[0].text = 'a'.repeat(5000); }),
      without(record, r => { r.turningPoint = { turn: 77, text: 'x' }; }),
    ];
    bad.forEach((value, i) => expect(isRecord(value), `case ${i}`).toBe(false));
    expect(isRecord({ ...record, daily: '2026-05-31', ladderRank: 3, modifiers: ['early_thaw'] })).toBe(true);
    expect(isRecord({ ...record, turningPoint: null, awards: [] })).toBe(true);
  });
});
