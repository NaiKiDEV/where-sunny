import { describe, expect, it } from 'vitest';
import { MAX_FORECAST_DAYS } from '../weather/openMeteo';
import {
  clampToHorizon,
  forecastHorizon,
  HORIZON_DAYS,
  horizonDates,
  horizonStatus,
  todayIsoDate,
} from './horizon';

// Everything is anchored on this "today" so the tests never depend on the clock.
const TODAY = '2026-08-01';

describe('HORIZON_DAYS', () => {
  it('tracks the weather module rather than hardcoding a second horizon', () => {
    expect(HORIZON_DAYS).toBe(MAX_FORECAST_DAYS);
    expect(HORIZON_DAYS).toBe(16);
  });
});

describe('todayIsoDate', () => {
  it('formats the local date of a given instant', () => {
    expect(todayIsoDate(new Date(2026, 7, 1, 23, 30))).toBe('2026-08-01');
  });
});

describe('forecastHorizon', () => {
  it('spans today through today + horizon - 1, inclusive', () => {
    expect(forecastHorizon(TODAY)).toEqual({ start: '2026-08-01', end: '2026-08-16' });
  });

  it('honours a custom horizon', () => {
    expect(forecastHorizon(TODAY, 7)).toEqual({ start: '2026-08-01', end: '2026-08-07' });
  });

  it('never produces an empty horizon', () => {
    expect(forecastHorizon(TODAY, 0)).toEqual({ start: '2026-08-01', end: '2026-08-01' });
    expect(forecastHorizon(TODAY, -5)).toEqual({ start: '2026-08-01', end: '2026-08-01' });
  });

  it('crosses a year boundary', () => {
    expect(forecastHorizon('2026-12-28', 16)).toEqual({ start: '2026-12-28', end: '2027-01-12' });
  });
});

describe('horizonStatus', () => {
  it('reports a fully forecastable span as within', () => {
    expect(horizonStatus({ start: '2026-08-03', end: '2026-08-09' }, TODAY)).toBe('within');
  });

  it('treats today itself and the last horizon day as within', () => {
    expect(horizonStatus({ start: '2026-08-01', end: '2026-08-16' }, TODAY)).toBe('within');
  });

  it('reports a span entirely in the past', () => {
    expect(horizonStatus({ start: '2026-07-10', end: '2026-07-31' }, TODAY)).toBe('past');
  });

  it('reports a span starting beyond the 16-day horizon', () => {
    expect(horizonStatus({ start: '2026-08-17', end: '2026-08-24' }, TODAY)).toBe('beyond');
  });

  it('reports partial when the span runs off the far end', () => {
    expect(horizonStatus({ start: '2026-08-10', end: '2026-08-24' }, TODAY)).toBe('partial');
  });

  it('reports partial when the span started before today but is still running', () => {
    expect(horizonStatus({ start: '2026-07-28', end: '2026-08-05' }, TODAY)).toBe('partial');
  });

  it('treats a span ending today as still in reach, not past', () => {
    expect(horizonStatus({ start: '2026-07-20', end: '2026-08-01' }, TODAY)).toBe('partial');
  });

  it('treats the day after the horizon as beyond', () => {
    expect(horizonStatus({ start: '2026-08-16', end: '2026-08-16' }, TODAY)).toBe('within');
    expect(horizonStatus({ start: '2026-08-17', end: '2026-08-17' }, TODAY)).toBe('beyond');
  });
});

describe('clampToHorizon', () => {
  it('leaves a fully forecastable span alone', () => {
    const range = { start: '2026-08-03', end: '2026-08-09' };
    expect(clampToHorizon(range, TODAY)).toEqual(range);
  });

  it('clamps the tail of a span that outruns the horizon', () => {
    expect(clampToHorizon({ start: '2026-08-10', end: '2026-08-24' }, TODAY)).toEqual({
      start: '2026-08-10',
      end: '2026-08-16',
    });
  });

  it('clamps the head of a span that already started', () => {
    expect(clampToHorizon({ start: '2026-07-28', end: '2026-08-05' }, TODAY)).toEqual({
      start: '2026-08-01',
      end: '2026-08-05',
    });
  });

  it('returns null for a past span', () => {
    expect(clampToHorizon({ start: '2026-07-10', end: '2026-07-31' }, TODAY)).toBeNull();
  });

  it('returns null for a span beyond the horizon', () => {
    expect(clampToHorizon({ start: '2026-09-01', end: '2026-09-14' }, TODAY)).toBeNull();
  });
});

describe('horizonDates', () => {
  it('expands the forecastable part of a span', () => {
    expect(horizonDates({ start: '2026-08-03', end: '2026-08-06' }, TODAY)).toEqual([
      '2026-08-03',
      '2026-08-04',
      '2026-08-05',
      '2026-08-06',
    ]);
  });

  it('never returns more dates than the horizon allows', () => {
    const dates = horizonDates({ start: '2026-08-01', end: '2027-08-01' }, TODAY);
    expect(dates).toHaveLength(HORIZON_DAYS);
    expect(dates[0]).toBe('2026-08-01');
    expect(dates[dates.length - 1]).toBe('2026-08-16');
  });

  it('is empty for a past span', () => {
    expect(horizonDates({ start: '2026-07-10', end: '2026-07-31' }, TODAY)).toEqual([]);
  });

  it('is empty for a span still beyond the horizon', () => {
    expect(horizonDates({ start: '2026-08-17', end: '2026-08-24' }, TODAY)).toEqual([]);
  });

  it('handles a single-day span', () => {
    expect(horizonDates({ start: '2026-08-05', end: '2026-08-05' }, TODAY)).toEqual(['2026-08-05']);
  });

  it('crosses a year boundary within the horizon', () => {
    const dates = horizonDates({ start: '2026-12-30', end: '2027-01-02' }, '2026-12-28');
    expect(dates).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });

  it('includes the leap day when the horizon straddles it', () => {
    const dates = horizonDates({ start: '2028-02-27', end: '2028-03-01' }, '2028-02-25');
    expect(dates).toEqual(['2028-02-27', '2028-02-28', '2028-02-29', '2028-03-01']);
  });
});
