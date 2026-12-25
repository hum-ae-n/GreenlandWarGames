import { describe, expect, it } from 'vitest';
import { buildRecord } from '../../src/features/recap/build';
import { drainEvents, emit } from '../../src/game/events';
import { collapseAt, PLAYED_AT } from './matches';

describe('a won vote', () => {
  it('is told once in the film', () => {
    const session = structuredClone(collapseAt('usa', 5, 11));
    const { game } = session;
    const turn = game.turn;
    const shared = { actor: 'russia', target: 'usa', zoneId: 'north_pole', importance: 3 } as const;
    // The two events a won vote emits, as support.ts writes them.
    emit(game, { ...shared, kind: 'support', title: 'North Pole votes for Russia', text: '', data: { status: 'won', by: 'russia', against: 'usa', support: 100 } });
    emit(game, { ...shared, kind: 'capture', title: 'Russia wins the vote in North Pole', text: '', data: { previousOwner: 'usa', peaceful: true } });
    drainEvents(game);
    const notes = buildRecord(session, PLAYED_AT)!.turns.find(t => t.turn === turn)!.notes;
    expect(notes).toContain('Russia wins the vote in North Pole');
    expect(notes).not.toContain('North Pole votes for Russia');
  });

  it('is told once when only the summary of the turn is left', () => {
    const session = structuredClone(collapseAt('usa', 5, 11));
    const { game } = session;
    const row = game.turnHistory![0];
    row.notable = ['Russia wins the vote in North Pole', 'North Pole votes for Russia', 'Something else happened'];
    game.log = (game.log ?? []).filter(e => e.turn !== row.turn);
    const notes = buildRecord(session, PLAYED_AT)!.turns.find(t => t.turn === row.turn)!.notes;
    expect(notes).toEqual(['Russia wins the vote in North Pole', 'Something else happened']);
  });
});
