import { describe, expect, it } from 'vitest';
import { captionOf, photoScale } from '../../src/features/map/photo';
import { game } from './helpers';

describe('the size of a picture', () => {
  it('is at least 1920 wide on a computer', () => {
    [[1440, 900], [1366, 768], [1024, 1300], [820, 1180]].forEach(([w, h]) =>
      expect(w * photoScale(w, h, 1)).toBeGreaterThanOrEqual(1919.9));
  });

  it('has a long side of at least 1920 on a phone', () => {
    expect(844 * photoScale(390, 844, 2)).toBeGreaterThanOrEqual(1919.9);
    expect(844 * photoScale(844, 390, 2)).toBeGreaterThanOrEqual(1919.9);
  });

  it('keeps every pixel of a sharp screen, up to what a phone can hold', () => {
    expect(photoScale(1440, 900, 2)).toBe(2);
    [[390, 844, 3], [2560, 1440, 3], [3840, 2160, 2]].forEach(([w, h, ratio]) => {
      const scale = photoScale(w, h, ratio);
      expect(w * h * scale * scale).toBeLessThanOrEqual(16e6 + 1);
    });
  });

  it('says what it is a picture of', () => {
    expect(captionOf({ ...game, turn: 7 })).toMatchObject({ left: 'Arctic Dominion', right: 'Satire', short: 'Turn 7 of 20' });
  });
});
