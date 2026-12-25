import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAILY_VERSION, dailyMatch, dailySpec, utcDate } from '../../src/features/career/daily';
import { recordMatch } from '../../src/features/career';
import { readProfile } from '../../src/features/career/profile';
import { canCombine } from '../../src/game/modifiers';
import { Storage, match } from './helpers';

const dates = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));

beforeEach(() => {
  vi.stubGlobal('localStorage', new Storage());
});

afterEach(() => vi.unstubAllGlobals());

describe('the daily operation', () => {
  it('is the same for a date and different between dates', () => {
    expect(dailySpec('2026-05-31')).toEqual(dailySpec('2026-05-31'));
    expect(new Set(dates.map(d => dailySpec(d).seed)).size).toBe(dates.length);
  });

  it('gives every date a new match since three more modifiers joined the list', () => {
    expect(DAILY_VERSION).toBe(3);
    expect(dailySpec('2026-12-24')).toMatchObject({ faction: 'china' });
  });

  it('takes its date from UTC', () => {
    expect(utcDate(new Date('2026-05-31T23:59:59Z'))).toBe('2026-05-31');
    expect(utcDate(new Date('2026-06-01T00:00:00Z'))).toBe('2026-06-01');
  });

  it('brings all four powers up in any four days', () => {
    for (let i = 0; i + 4 <= dates.length; i++) {
      expect(new Set(dates.slice(i, i + 4).map(d => dailySpec(d).faction)).size).toBe(4);
    }
  });

  it('only picks modifiers that go together', () => {
    for (const date of dates) expect(canCombine(dailySpec(date).modifiers)).toBe(true);
  });

  it('starts a match that carries its date', () => {
    const spec = dailySpec('2026-05-31');
    expect(dailyMatch(spec)).toMatchObject({ faction: spec.faction, seed: spec.seed, daily: '2026-05-31', guided: false });
  });

  it('keeps the first finished attempt and marks later ones as practice', () => {
    const first = match({ id: 'a', daily: '2026-05-31', points: 80, result: 'defeat' });
    const second = match({ id: 'b', daily: '2026-05-31', points: 200 });
    expect(recordMatch(first.record, first.session)?.daily?.counted).toBe(true);
    const news = recordMatch(second.record, second.session);
    expect(news?.daily).toMatchObject({ counted: false, result: { points: 80, place: 1, result: 'defeat' } });
    expect(readProfile().dailies['2026-05-31'].points).toBe(80);
    expect(readProfile().counts.dailies).toBe(1);
  });
});
