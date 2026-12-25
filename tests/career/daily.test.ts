import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAILY_VERSION, dailyMatch, dailySpec, utcDate } from '../../src/features/career/daily';
import { dailyNews } from '../../src/features/career/headlines';
import { recordMatch } from '../../src/features/career';
import { readProfile } from '../../src/features/career/profile';
import { MODIFIERS, canCombine } from '../../src/game/modifiers';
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

  it('has a headline of its own on each of 60 days in a row, wherever they begin (GEO-29)', () => {
    const many = Array.from({ length: 400 }, (_, i) => new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10)).map(d => dailyNews(dailySpec(d)));
    for (let i = 0; i + 60 <= many.length; i++) expect(new Set(many.slice(i, i + 60).map(n => n.headline)).size).toBe(60);
    expect(dailyNews(dailySpec('2026-12-25'))).toEqual(dailyNews(dailySpec('2026-12-25')));
    for (const { headline, briefing } of many) {
      expect(headline.length).toBeLessThanOrEqual(36);
      expect(briefing.length).toBeLessThanOrEqual(230);
    }
  });

  it('says something about every modifier', () => {
    const spec = dailySpec('2026-12-25');
    const plain = dailyNews({ ...spec, modifiers: [] }).briefing;
    const told = MODIFIERS.map(({ id }) => dailyNews({ ...spec, modifiers: [id] }).briefing);
    expect(told.every(text => text.startsWith(plain) && text.length > plain.length)).toBe(true);
    expect(new Set(told).size).toBe(MODIFIERS.length);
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
