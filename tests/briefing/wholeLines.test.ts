import { describe, expect, it } from 'vitest';
import { wholeCut } from '../../src/features/briefing/wholeLines';

const lines = (from: number, count: number, step = 20): { top: number; bottom: number }[] =>
  Array.from({ length: count }, (_, i) => ({ top: from + i * step, bottom: from + i * step + 16 }));

describe('where the slip ends', () => {
  it('ends before the line that would be sliced', () => {
    expect(wholeCut(lines(0, 6), 70)).toBe(60);
  });

  it('keeps all the room when the edge falls between two lines', () => {
    expect(wholeCut(lines(0, 6), 58)).toBe(58);
  });

  it('spares a picture and the text beside it', () => {
    // A portrait from 40 to 84, and lines that would allow a cut at 58.
    expect(wholeCut([...lines(0, 6), { top: 40, bottom: 84 }], 58)).toBe(40);
  });
});
