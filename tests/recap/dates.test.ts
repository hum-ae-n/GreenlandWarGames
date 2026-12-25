import { describe, expect, it } from 'vitest';
import { buildRecord } from '../../src/features/recap/build';
import { isRecord } from '../../src/features/recap/record';
import type { MatchRecord } from '../../src/features/recap/record';
import { dateOf, firstYearOf } from '../../src/features/recap/words';
import { OLD_START_YEAR, START_YEAR } from '../../src/game/calendar';
import { collapseAt, PLAYED_AT } from './matches';

describe('the dates of a match', () => {
  const record = buildRecord(collapseAt('usa', 5, 11), PLAYED_AT)!;

  it('start in the year the match started', () => {
    expect(record.startYear).toBe(START_YEAR);
    expect(dateOf(record, 0)).toBe(`Opening, ${START_YEAR}`);
    expect(dateOf(record, 1)).toBe(`Summer ${START_YEAR}`);
    expect(dateOf(record, 4)).toBe(`Winter ${START_YEAR + 1}`);
    expect(isRecord(record)).toBe(true);
  });

  it('keep the year of a match begun before this version', () => {
    const session = structuredClone(collapseAt('usa', 5, 11));
    session.game.year = OLD_START_YEAR + Math.floor((session.game.turn - 1) / 2);
    expect(buildRecord(session, PLAYED_AT)!.startYear).toBe(OLD_START_YEAR);
  });

  it('read a saved record without a year as one from the old calendar', () => {
    const old = JSON.parse(JSON.stringify(record)) as MatchRecord;
    delete old.startYear;
    expect(old.v).toBe(1);
    expect(isRecord(old)).toBe(true);
    expect(firstYearOf(old)).toBe(OLD_START_YEAR);
    expect(dateOf(old, 3)).toBe(`Summer ${OLD_START_YEAR + 1}`);
  });

  it('refuse a year that is no year', () => {
    expect(isRecord({ ...record, startYear: '2027' })).toBe(false);
    expect(isRecord({ ...record, startYear: 2027.5 })).toBe(false);
  });
});
