import { describe, expect, it } from 'vitest';
import type { ScoredDay } from '../core/types';
import { sunTimesLine, verdictLine } from './verdict';

const NOW = new Date(2026, 7, 9); // 2026-08-09, a Sunday - local time

function day(overrides: Partial<ScoredDay> = {}): ScoredDay {
  return {
    date: '2026-08-15',
    sunshineDuration: 46_800, // 13 h
    daylightDuration: 54_000,
    cloudCoverMean: 8,
    precipProbMax: 0,
    tempMax: 28,
    tempMin: 19,
    weatherCode: 0,
    score: 92,
    ...overrides,
  };
}

describe('verdictLine', () => {
  it('states the sunshine and the dry window for a clear day', () => {
    expect(verdictLine(day(), NOW)).toBe('13h of sun and no rain in the window on Sat.');
  });

  it('names the rain chance once it is worth mentioning', () => {
    expect(verdictLine(day({ precipProbMax: 60 }), NOW)).toBe(
      '13h of sun and a 60% chance of rain on Sat.',
    );
  });

  it('treats a low chance as no rain rather than quoting a non-event', () => {
    expect(verdictLine(day({ precipProbMax: 5 }), NOW)).toContain('no rain in the window');
  });

  it('does not quote a duration the forecast cannot support', () => {
    expect(verdictLine(day({ sunshineDuration: 600 }), NOW)).toBe(
      'Barely any sun and no rain in the window on Sat.',
    );
  });

  it('reads naturally for today and tomorrow instead of naming a weekday', () => {
    expect(verdictLine(day({ date: '2026-08-09' }), NOW)).toContain(' today.');
    expect(verdictLine(day({ date: '2026-08-10' }), NOW)).toContain(' tomorrow.');
  });
});

describe('sunTimesLine', () => {
  it('joins both times with a middot', () => {
    const line = sunTimesLine(day({ sunrise: '2026-08-15T07:24', sunset: '2026-08-15T21:06' }));
    expect(line).toBe('Sunrise 07:24 · Sunset 21:06');
  });

  it('renders whichever time the forecast actually carried', () => {
    expect(sunTimesLine(day({ sunrise: '2026-08-15T07:24' }))).toBe('Sunrise 07:24');
  });

  it('is null when the forecast carried neither, rather than half a line', () => {
    expect(sunTimesLine(day())).toBeNull();
  });
});
