import { describe, expect, it } from 'vitest';
import { overlap, placeCard } from '../../src/features/guide/place';
import type { Box } from '../../src/features/guide/place';
import { clearOf } from '../../src/features/zone/battleStageDraw';

describe('a damage number and the result stamp', () => {
  const stamp = { x: 300, y: 40, w: 400, h: 90 };

  it('leaves a number alone that is clear of the stamp', () => {
    expect(clearOf(stamp, 100, 80, 20, 20)).toBe(80);
    expect(clearOf(stamp, 500, 200, 20, 20)).toBe(200);
    expect(clearOf(null, 500, 80, 20, 20)).toBe(80);
  });

  it('moves a number the stamp would cover to just under it', () => {
    const y = clearOf(stamp, 500, 80, 20, 20);
    expect(y - 20).toBeGreaterThanOrEqual(stamp.y + stamp.h);
  });
});

describe('a place for the card of the guide', () => {
  const covers = (box: Box, others: Box[]): boolean => others.some(other => overlap(box, other) > 0);

  it('finds the gap where the card fits, and lies on something only where none is high enough', () => {
    const view = { width: 390, height: 844 };
    const never = [{ left: 0, top: 0, width: 390, height: 146 }, { left: 0, top: 403, width: 390, height: 441 }];
    expect(covers(placeCard({ width: 300, height: 290 }, view, null, [], never), never)).toBe(true);
    expect(covers(placeCard({ width: 372, height: 100 }, view, null, [], never), never)).toBe(false);
  });

  it('finds a gap that is hardly higher than the card (ISS-274)', () => {
    const view = { width: 360, height: 640 };
    for (let gap = 146; gap <= 230; gap += 7) {
      const never = [{ left: 0, top: 0, width: 360, height: gap }, { left: 0, top: gap + 112, width: 360, height: 640 }];
      expect(covers(placeCard({ width: 344, height: 104 }, view, null, [], never), never)).toBe(false);
    }
  });
});
