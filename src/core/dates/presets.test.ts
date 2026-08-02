import { describe, expect, it } from 'vitest';
import { windowDates } from '../scoring/window';
import type { WindowId } from '../types';
import { matchingWindow, resolveTravelRange, stayWindow, windowRange } from './presets';

// 2026-07-10 is a Friday.
const FRIDAY = new Date(2026, 6, 10, 15, 30);
const SUNDAY = new Date(2026, 6, 12);
const ALL_WINDOWS: WindowId[] = ['today', 'tomorrow', 'weekend', 'week'];

describe('windowRange', () => {
  it('resolves every preset to a concrete span', () => {
    expect(windowRange('today', FRIDAY)).toEqual({ start: '2026-07-10', end: '2026-07-10' });
    expect(windowRange('tomorrow', FRIDAY)).toEqual({ start: '2026-07-11', end: '2026-07-11' });
    expect(windowRange('weekend', FRIDAY)).toEqual({ start: '2026-07-11', end: '2026-07-12' });
    expect(windowRange('week', FRIDAY)).toEqual({ start: '2026-07-10', end: '2026-07-16' });
  });

  it('follows the "what is left of the weekend" rule on a Sunday', () => {
    expect(windowRange('weekend', SUNDAY)).toEqual({ start: '2026-07-12', end: '2026-07-12' });
  });

  it('stays in step with windowDates for every preset and weekday', () => {
    for (const id of ALL_WINDOWS) {
      for (let dow = 0; dow < 7; dow++) {
        const now = new Date(2026, 6, 5 + dow); // 2026-07-05 is a Sunday
        const dates = windowDates(id, now);
        expect(windowRange(id, now)).toEqual({
          start: dates[0],
          end: dates[dates.length - 1],
        });
      }
    }
  });
});

describe('resolveTravelRange', () => {
  it('prefers an explicit range over the preset', () => {
    const picked = { start: '2026-08-10', end: '2026-08-24' };
    expect(resolveTravelRange(picked, 'today', FRIDAY)).toEqual(picked);
  });

  it('falls back to the preset when no range is set', () => {
    expect(resolveTravelRange(null, 'weekend', FRIDAY)).toEqual({
      start: '2026-07-11',
      end: '2026-07-12',
    });
    expect(resolveTravelRange(undefined, 'today', FRIDAY)).toEqual({
      start: '2026-07-10',
      end: '2026-07-10',
    });
  });

  it('normalizes a reversed explicit range', () => {
    expect(resolveTravelRange({ start: '2026-08-24', end: '2026-08-10' }, 'today', FRIDAY)).toEqual({
      start: '2026-08-10',
      end: '2026-08-24',
    });
  });

  it('falls back to the preset when the stored range is corrupt', () => {
    const corrupt = { start: 'nope', end: '2026-08-24' } as unknown as {
      start: string;
      end: string;
    };
    expect(resolveTravelRange(corrupt, 'today', FRIDAY)).toEqual({
      start: '2026-07-10',
      end: '2026-07-10',
    });
  });
});

describe('matchingWindow', () => {
  it('recognises each preset span as that preset', () => {
    for (const id of ALL_WINDOWS) {
      expect(matchingWindow(windowRange(id, FRIDAY), FRIDAY)).toBe(id);
    }
  });

  it('returns null for a custom span', () => {
    expect(matchingWindow({ start: '2026-08-10', end: '2026-08-24' }, FRIDAY)).toBeNull();
  });

  it('stops matching once the preset has moved on', () => {
    const weekendRange = windowRange('weekend', FRIDAY);
    const laterMonday = new Date(2026, 6, 13);
    expect(matchingWindow(weekendRange, FRIDAY)).toBe('weekend');
    expect(matchingWindow(weekendRange, laterMonday)).toBeNull();
  });

  it('returns null for a corrupt range', () => {
    const corrupt = { start: '2026-02-30', end: '2026-03-02' };
    expect(matchingWindow(corrupt, FRIDAY)).toBeNull();
  });
});

describe('stayWindow', () => {
  it('maps a multi-day span straight onto check-in/check-out', () => {
    expect(stayWindow({ start: '2026-08-10', end: '2026-08-24' })).toEqual({
      checkIn: '2026-08-10',
      checkOut: '2026-08-24',
    });
  });

  it('gives a single-day span one night so providers accept it', () => {
    expect(stayWindow({ start: '2026-08-10', end: '2026-08-10' })).toEqual({
      checkIn: '2026-08-10',
      checkOut: '2026-08-11',
    });
  });

  it('rolls a single-day span over a month boundary', () => {
    expect(stayWindow({ start: '2026-07-31', end: '2026-07-31' })).toEqual({
      checkIn: '2026-07-31',
      checkOut: '2026-08-01',
    });
  });

  it('rolls a single-day span over a year boundary', () => {
    expect(stayWindow({ start: '2026-12-31', end: '2026-12-31' })).toEqual({
      checkIn: '2026-12-31',
      checkOut: '2027-01-01',
    });
  });

  it('always yields a check-out strictly after check-in', () => {
    const spans = [
      { start: '2026-08-10', end: '2026-08-10' },
      { start: '2026-08-10', end: '2026-08-11' },
      { start: '2028-02-28', end: '2028-02-28' },
    ];
    for (const span of spans) {
      const { checkIn, checkOut } = stayWindow(span);
      expect(checkOut > checkIn).toBe(true);
    }
  });
});
