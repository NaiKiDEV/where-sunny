import { describe, expect, it } from 'vitest';
import {
  addMinutesToClock,
  arrivesAfterSunset,
  clockToMinutes,
  estimateEtaMinutes,
  minutesSinceMidnight,
} from './arrivalTiming';

const at = (hours: number, minutes: number) => new Date(2026, 5, 1, hours, minutes, 30);

describe('clockToMinutes', () => {
  it('converts HH:MM to minutes since midnight', () => {
    expect(clockToMinutes('00:00')).toBe(0);
    expect(clockToMinutes('06:05')).toBe(365);
    expect(clockToMinutes('21:30')).toBe(1290);
  });

  it('returns null for anything that is not a zero-padded HH:MM clock', () => {
    expect(clockToMinutes('')).toBeNull();
    expect(clockToMinutes('9:30')).toBeNull();
    expect(clockToMinutes('21:30:00')).toBeNull();
  });
});

describe('minutesSinceMidnight', () => {
  it('ignores seconds', () => {
    expect(minutesSinceMidnight(at(14, 7))).toBe(14 * 60 + 7);
  });
});

describe('addMinutesToClock', () => {
  it('adds minutes to the given moment and formats as HH:MM', () => {
    expect(addMinutesToClock(at(9, 15), 50)).toBe('10:05');
  });

  it('wraps past midnight', () => {
    expect(addMinutesToClock(at(23, 50), 20)).toBe('00:10');
  });

  it('does not mutate the date it is given', () => {
    const now = at(9, 15);
    addMinutesToClock(now, 120);
    expect(now.getHours()).toBe(9);
  });
});

describe('estimateEtaMinutes', () => {
  it('divides distance by speed and rounds to whole minutes', () => {
    expect(estimateEtaMinutes(30, 25)).toBe(20);
    expect(estimateEtaMinutes(10, 13)).toBe(13);
  });

  it('returns null without a distance', () => {
    expect(estimateEtaMinutes(null, 20)).toBeNull();
  });

  it('returns null when the speed is missing or too slow to trust', () => {
    expect(estimateEtaMinutes(10, null)).toBeNull();
    expect(estimateEtaMinutes(10, 0)).toBeNull();
    expect(estimateEtaMinutes(10, 1)).toBeNull();
    expect(estimateEtaMinutes(10, 1.5)).not.toBeNull();
  });
});

describe('arrivesAfterSunset', () => {
  const base = { etaMinutes: 60, sunsetClock: '20:00', now: at(19, 30) };

  it('trusts the forecast hour at the destination when there is one', () => {
    expect(arrivesAfterSunset({ ...base, arrivalIsDay: false })).toBe(true);
    expect(arrivesAfterSunset({ ...base, arrivalIsDay: true })).toBe(false);
  });

  it('falls back to comparing the arrival clock with sunset', () => {
    expect(arrivesAfterSunset({ ...base, arrivalIsDay: null })).toBe(true);
    expect(arrivesAfterSunset({ ...base, arrivalIsDay: null, etaMinutes: 20 })).toBe(false);
  });

  it('is false when the arrival crosses midnight', () => {
    expect(
      arrivesAfterSunset({ ...base, arrivalIsDay: null, now: at(23, 0), etaMinutes: 90 }),
    ).toBe(false);
  });

  it('is false without an ETA or a usable sunset', () => {
    expect(arrivesAfterSunset({ ...base, arrivalIsDay: null, etaMinutes: null })).toBe(false);
    expect(arrivesAfterSunset({ ...base, arrivalIsDay: null, sunsetClock: null })).toBe(false);
    expect(arrivesAfterSunset({ ...base, arrivalIsDay: null, sunsetClock: 'dusk' })).toBe(false);
  });
});
