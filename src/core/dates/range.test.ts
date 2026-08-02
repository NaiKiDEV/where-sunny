import { describe, expect, it } from 'vitest';
import {
  daysUntilRangeStart,
  intersectRanges,
  isDateInRange,
  isIsoDate,
  makeDateRange,
  MAX_RANGE_DAYS,
  normalizeDateRange,
  rangeDates,
  rangeLengthDays,
  rangesOverlap,
  sameDateRange,
} from './range';

describe('isIsoDate', () => {
  it('accepts real calendar dates', () => {
    expect(isIsoDate('2026-08-10')).toBe(true);
    expect(isIsoDate('2026-12-31')).toBe(true);
    expect(isIsoDate('2028-02-29')).toBe(true); // 2028 is a leap year
  });

  it('rejects impossible days instead of rolling them forward', () => {
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2027-02-29')).toBe(false); // 2027 is not a leap year
    expect(isIsoDate('2026-04-31')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('2026-00-10')).toBe(false);
  });

  it('rejects anything that is not a YYYY-MM-DD string', () => {
    expect(isIsoDate('2026-8-10')).toBe(false);
    expect(isIsoDate('10/08/2026')).toBe(false);
    expect(isIsoDate('2026-08-10T12:00:00Z')).toBe(false);
    expect(isIsoDate('')).toBe(false);
    expect(isIsoDate(null)).toBe(false);
    expect(isIsoDate(20260810)).toBe(false);
  });
});

describe('normalizeDateRange', () => {
  it('keeps a well-ordered range as-is', () => {
    expect(normalizeDateRange({ start: '2026-08-10', end: '2026-08-24' })).toEqual({
      start: '2026-08-10',
      end: '2026-08-24',
    });
  });

  it('swaps a range whose start is after its end', () => {
    expect(normalizeDateRange({ start: '2026-08-24', end: '2026-08-10' })).toEqual({
      start: '2026-08-10',
      end: '2026-08-24',
    });
  });

  it('accepts a single-day range', () => {
    expect(normalizeDateRange({ start: '2026-08-10', end: '2026-08-10' })).toEqual({
      start: '2026-08-10',
      end: '2026-08-10',
    });
  });

  it('returns null for malformed or missing input', () => {
    expect(normalizeDateRange(null)).toBeNull();
    expect(normalizeDateRange(undefined)).toBeNull();
    expect(normalizeDateRange('2026-08-10')).toBeNull();
    expect(normalizeDateRange({})).toBeNull();
    expect(normalizeDateRange({ start: '2026-08-10' })).toBeNull();
    expect(normalizeDateRange({ start: '2026-02-30', end: '2026-03-02' })).toBeNull();
  });

  it('does not mutate the input object', () => {
    const input = { start: '2026-08-24', end: '2026-08-10' };
    normalizeDateRange(input);
    expect(input).toEqual({ start: '2026-08-24', end: '2026-08-10' });
  });
});

describe('makeDateRange', () => {
  it('builds and orders a range from two dates', () => {
    expect(makeDateRange('2026-08-24', '2026-08-10')).toEqual({
      start: '2026-08-10',
      end: '2026-08-24',
    });
  });

  it('returns null when either date is invalid', () => {
    expect(makeDateRange('2026-08-10', 'nope')).toBeNull();
  });
});

describe('rangeLengthDays', () => {
  it('counts a single-day range as one day', () => {
    expect(rangeLengthDays({ start: '2026-08-10', end: '2026-08-10' })).toBe(1);
  });

  it('counts both ends inclusively', () => {
    expect(rangeLengthDays({ start: '2026-08-10', end: '2026-08-24' })).toBe(15);
  });

  it('handles month lengths', () => {
    expect(rangeLengthDays({ start: '2026-02-01', end: '2026-02-28' })).toBe(28);
    expect(rangeLengthDays({ start: '2026-04-01', end: '2026-04-30' })).toBe(30);
    expect(rangeLengthDays({ start: '2026-07-01', end: '2026-07-31' })).toBe(31);
  });

  it('handles a leap February', () => {
    expect(rangeLengthDays({ start: '2028-02-01', end: '2028-02-29' })).toBe(29);
    expect(rangeLengthDays({ start: '2028-01-01', end: '2028-12-31' })).toBe(366);
    expect(rangeLengthDays({ start: '2026-01-01', end: '2026-12-31' })).toBe(365);
  });

  it('spans a year boundary', () => {
    expect(rangeLengthDays({ start: '2026-12-28', end: '2027-01-03' })).toBe(7);
  });
});

describe('rangeDates', () => {
  it('expands a range inclusively and in order', () => {
    expect(rangeDates({ start: '2026-08-10', end: '2026-08-13' })).toEqual([
      '2026-08-10',
      '2026-08-11',
      '2026-08-12',
      '2026-08-13',
    ]);
  });

  it('expands a single-day range to one date', () => {
    expect(rangeDates({ start: '2026-08-10', end: '2026-08-10' })).toEqual(['2026-08-10']);
  });

  it('crosses a month boundary with the right month length', () => {
    expect(rangeDates({ start: '2026-02-27', end: '2026-03-02' })).toEqual([
      '2026-02-27',
      '2026-02-28',
      '2026-03-01',
      '2026-03-02',
    ]);
  });

  it('includes the leap day in a leap year', () => {
    expect(rangeDates({ start: '2028-02-27', end: '2028-03-01' })).toEqual([
      '2028-02-27',
      '2028-02-28',
      '2028-02-29',
      '2028-03-01',
    ]);
  });

  it('crosses a year boundary', () => {
    expect(rangeDates({ start: '2026-12-30', end: '2027-01-02' })).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('honours an explicit cap', () => {
    expect(rangeDates({ start: '2026-08-10', end: '2026-08-24' }, 3)).toEqual([
      '2026-08-10',
      '2026-08-11',
      '2026-08-12',
    ]);
  });

  it('caps a pathological range rather than allocating unboundedly', () => {
    const dates = rangeDates({ start: '2026-01-01', end: '2099-01-01' });
    expect(dates).toHaveLength(MAX_RANGE_DAYS);
  });
});

describe('isDateInRange', () => {
  const range = { start: '2026-08-10', end: '2026-08-24' };

  it('includes both ends', () => {
    expect(isDateInRange('2026-08-10', range)).toBe(true);
    expect(isDateInRange('2026-08-24', range)).toBe(true);
    expect(isDateInRange('2026-08-17', range)).toBe(true);
  });

  it('excludes dates outside', () => {
    expect(isDateInRange('2026-08-09', range)).toBe(false);
    expect(isDateInRange('2026-08-25', range)).toBe(false);
  });
});

describe('rangesOverlap / intersectRanges', () => {
  const august = { start: '2026-08-10', end: '2026-08-24' };

  it('finds a partial overlap', () => {
    const other = { start: '2026-08-20', end: '2026-09-05' };
    expect(rangesOverlap(august, other)).toBe(true);
    expect(intersectRanges(august, other)).toEqual({ start: '2026-08-20', end: '2026-08-24' });
  });

  it('treats a single shared day as an overlap', () => {
    const other = { start: '2026-08-24', end: '2026-08-30' };
    expect(rangesOverlap(august, other)).toBe(true);
    expect(intersectRanges(august, other)).toEqual({ start: '2026-08-24', end: '2026-08-24' });
  });

  it('returns null for disjoint ranges', () => {
    const other = { start: '2026-08-25', end: '2026-08-30' };
    expect(rangesOverlap(august, other)).toBe(false);
    expect(intersectRanges(august, other)).toBeNull();
  });

  it('returns the inner range when one contains the other', () => {
    const inner = { start: '2026-08-14', end: '2026-08-16' };
    expect(intersectRanges(august, inner)).toEqual(inner);
    expect(intersectRanges(inner, august)).toEqual(inner);
  });

  it('is symmetric', () => {
    const other = { start: '2026-08-20', end: '2026-09-05' };
    expect(intersectRanges(august, other)).toEqual(intersectRanges(other, august));
  });
});

describe('daysUntilRangeStart', () => {
  it('counts forward to a future span', () => {
    expect(daysUntilRangeStart({ start: '2026-08-10', end: '2026-08-24' }, '2026-08-01')).toBe(9);
  });

  it('is zero on the first day', () => {
    expect(daysUntilRangeStart({ start: '2026-08-10', end: '2026-08-24' }, '2026-08-10')).toBe(0);
  });

  it('goes negative once the span has begun', () => {
    expect(daysUntilRangeStart({ start: '2026-08-10', end: '2026-08-24' }, '2026-08-15')).toBe(-5);
  });

  it('counts across a year boundary', () => {
    expect(daysUntilRangeStart({ start: '2027-01-02', end: '2027-01-05' }, '2026-12-30')).toBe(3);
  });
});

describe('sameDateRange', () => {
  it('compares by value', () => {
    expect(
      sameDateRange({ start: '2026-08-10', end: '2026-08-24' }, { start: '2026-08-10', end: '2026-08-24' }),
    ).toBe(true);
    expect(
      sameDateRange({ start: '2026-08-10', end: '2026-08-24' }, { start: '2026-08-10', end: '2026-08-25' }),
    ).toBe(false);
  });

  it('treats two nulls as the same and one null as different', () => {
    expect(sameDateRange(null, null)).toBe(true);
    expect(sameDateRange(null, { start: '2026-08-10', end: '2026-08-24' })).toBe(false);
    expect(sameDateRange({ start: '2026-08-10', end: '2026-08-24' }, null)).toBe(false);
  });
});
