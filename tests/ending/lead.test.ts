import { describe, expect, it } from 'vitest';
import { tell } from '../../src/features/ending/epilogue';
import { sampleOf } from '../../src/features/ending/samples';
import type { FactionId } from '../../src/types/game';

const MAJOR: FactionId[] = ['usa', 'russia', 'china', 'eu'];

/** A match on points whose lead changed hands on the turn asked for and stayed there. */
const overtaken = (turn: number): string => {
  const session = sampleOf({ type: 'points', side: 'mine' });
  const { game } = session;
  const last = game.outcome!.turn;
  // The sample jumps to the last turn, so that turn is written down here as a whole match would have it.
  const history = game.turnHistory!;
  while (history.at(-1)!.turn < last) history.push({ ...structuredClone(history.at(-1)!), turn: history.at(-1)!.turn + 1 });
  for (const row of game.turnHistory!) row.points = { ...row.points, usa: row.turn < turn ? 10 : 900, russia: 500, china: 1, eu: 2 };
  for (const f of MAJOR) game.factions[f].victoryPoints = game.turnHistory!.at(-1)!.points[f];
  // The weightiest facts are picked with a little luck, so look through a few seeds for the one about the lead.
  for (let seed = 0; seed < 40; seed++) {
    game.rng!.seed = seed;
    const line = tell(session).lines.find(l => l.claim.kind === 'lead');
    if (line) return line.text;
  }
  throw new Error('the lead was never told');
};

describe('the sentence about the lead', () => {
  it('does not say the lead was never given back when there was no time to give it back', () => {
    const last = sampleOf({ type: 'points', side: 'mine' }).game.outcome!.turn;
    expect(overtaken(last)).toBe(`Only on turn ${last}, the very last one, you overtook Russia on points.`);
    expect(overtaken(last - 1)).toBe(`You overtook Russia on points as late as turn ${last - 1}, with one turn left to answer it.`);
    expect(overtaken(last - 2)).toContain('never gave the lead back');
    expect(overtaken(5)).toContain('never gave the lead back');
  }, 120_000);
});
