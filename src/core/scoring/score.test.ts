import { describe, expect, it } from 'vitest';
import type { DayForecast } from '../types';
import {
  comfortTemp,
  rainAmountPenaltyFactor,
  scoreDay,
  temperatureComfort,
  windPenaltyFactor,
} from './score';

function day(overrides: Partial<DayForecast> = {}): DayForecast {
  return {
    date: '2026-07-10',
    sunshineDuration: 40_000,
    daylightDuration: 50_000,
    cloudCoverMean: 20,
    precipProbMax: 10,
    tempMax: 22,
    tempMin: 14,
    weatherCode: 1,
    ...overrides,
  };
}

describe('temperatureComfort', () => {
  it('is 1 across the 18–26 °C plateau', () => {
    expect(temperatureComfort(18)).toBe(1);
    expect(temperatureComfort(22)).toBe(1);
    expect(temperatureComfort(26)).toBe(1);
  });

  it('falls to 0 at the cold and hot limits', () => {
    expect(temperatureComfort(0)).toBe(0);
    expect(temperatureComfort(-10)).toBe(0);
    expect(temperatureComfort(38)).toBe(0);
    expect(temperatureComfort(45)).toBe(0);
  });

  it('is halfway between limit and plateau at the midpoint', () => {
    expect(temperatureComfort(9)).toBeCloseTo(0.5, 5);
    expect(temperatureComfort(32)).toBeCloseTo(0.5, 5);
  });
});

describe('scoreDay', () => {
  it('gives a perfect day 100', () => {
    const perfect = day({
      sunshineDuration: 50_000,
      daylightDuration: 50_000,
      cloudCoverMean: 0,
      precipProbMax: 0,
      tempMax: 22,
    });
    expect(scoreDay(perfect)).toBe(100);
  });

  it('gives a fully overcast rainy day 0', () => {
    const miserable = day({
      sunshineDuration: 0,
      cloudCoverMean: 100,
      precipProbMax: 100,
      tempMax: 8,
    });
    expect(scoreDay(miserable)).toBe(0);
  });

  it('rewards more sunshine, all else equal', () => {
    const cloudy = scoreDay(day({ sunshineDuration: 10_000 }));
    const sunny = scoreDay(day({ sunshineDuration: 45_000 }));
    expect(sunny).toBeGreaterThan(cloudy);
  });

  it('penalizes rain probability', () => {
    const dry = scoreDay(day({ precipProbMax: 0 }));
    const wet = scoreDay(day({ precipProbMax: 80 }));
    expect(dry).toBeGreaterThan(wet);
  });

  it('penalizes uncomfortable temperatures', () => {
    const mild = scoreDay(day({ tempMax: 22 }));
    const freezing = scoreDay(day({ tempMax: -5 }));
    const scorching = scoreDay(day({ tempMax: 41 }));
    expect(mild).toBeGreaterThan(freezing);
    expect(mild).toBeGreaterThan(scorching);
  });

  it('handles zero daylight (polar night) without NaN', () => {
    const polar = day({ daylightDuration: 0, sunshineDuration: 0 });
    const score = scoreDay(polar);
    expect(Number.isFinite(score)).toBe(true);
    expect(score).toBeGreaterThanOrEqual(0);
  });

  it('stays within 0–100', () => {
    for (let cloud = 0; cloud <= 100; cloud += 25) {
      for (let rain = 0; rain <= 100; rain += 25) {
        const score = scoreDay(day({ cloudCoverMean: cloud, precipProbMax: rain }));
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(100);
      }
    }
  });

  it('scores identically when enriched fields are absent (backward compatible)', () => {
    // A fixture with no apparentTempMax/windMax must score exactly as before.
    expect(scoreDay(day({ tempMax: 22 }))).toBe(scoreDay(day({ tempMax: 22, windMax: 5 })));
  });

  it('reads feels-like temperature for comfort when present', () => {
    // Dry-bulb sits in the comfort plateau, but it feels frigid in the wind.
    const dryBulbComfortable = scoreDay(day({ tempMax: 20 }));
    const feelsFrigid = scoreDay(day({ tempMax: 20, apparentTempMax: 2 }));
    expect(feelsFrigid).toBeLessThan(dryBulbComfortable);
  });

  it('penalizes a strong wind', () => {
    const calm = scoreDay(day({ windMax: 10 }));
    const gale = scoreDay(day({ windMax: 60 }));
    expect(calm).toBeGreaterThan(gale);
  });
});

describe('scoreDay rain amount (model v2)', () => {
  // The regression that would matter most: every dry day in every ranking must
  // keep the score it had before rain amount existed. Absent fields, explicit
  // zeroes, and a trace of damp all have to land on the pre-v2 number.
  it('does not move the score of a day with no precipitation', () => {
    const baseline = scoreDay(day());
    expect(scoreDay(day({ precipSum: 0, precipHours: 0 }))).toBe(baseline);
    expect(scoreDay(day({ precipSum: 0 }))).toBe(baseline);
    expect(scoreDay(day({ precipHours: 0 }))).toBe(baseline);
  });

  it('scores a cached pre-v2 forecast exactly as it scores a dry one', () => {
    // IndexedDB rehydrates forecasts saved before these fields existed; those
    // days must fall back to the probability-only penalty, not to a guess.
    const cached = day({ precipProbMax: 70, windMax: 12 });
    const dry = day({ precipProbMax: 70, windMax: 12, precipSum: 0, precipHours: 0 });
    expect(scoreDay(cached)).toBe(scoreDay(dry));
  });

  it('barely registers light drizzle', () => {
    const dry = scoreDay(day({ precipProbMax: 60, precipSum: 0, precipHours: 0 }));
    const drizzle = scoreDay(day({ precipProbMax: 60, precipSum: 0.3, precipHours: 1.5 }));
    expect(dry - drizzle).toBeLessThanOrEqual(3);
  });

  it('clearly punishes a downpour beyond what probability alone does', () => {
    // Same 80% chance either way: only the amount differs.
    const drizzle = scoreDay(day({ precipProbMax: 80, precipSum: 0.3, precipHours: 1 }));
    const downpour = scoreDay(day({ precipProbMax: 80, precipSum: 25, precipHours: 9 }));
    expect(drizzle - downpour).toBeGreaterThanOrEqual(15);
  });

  it('stacks with the probability penalty rather than replacing it', () => {
    const wetButUnlikely = scoreDay(day({ precipProbMax: 10, precipSum: 20, precipHours: 9 }));
    const wetAndLikely = scoreDay(day({ precipProbMax: 90, precipSum: 20, precipHours: 9 }));
    const dryAndLikely = scoreDay(day({ precipProbMax: 90, precipSum: 0, precipHours: 0 }));
    expect(wetAndLikely).toBeLessThan(wetButUnlikely);
    expect(wetAndLikely).toBeLessThan(dryAndLikely);
  });

  it('stays within 0–100 across the rain grid', () => {
    for (const mm of [0, 0.5, 5, 20, 80]) {
      for (const hours of [0, 1, 4, 12, 24]) {
        for (const prob of [0, 50, 100]) {
          const score = scoreDay(day({ precipProbMax: prob, precipSum: mm, precipHours: hours }));
          expect(score).toBeGreaterThanOrEqual(0);
          expect(score).toBeLessThanOrEqual(100);
        }
      }
    }
  });
});

describe('rainAmountPenaltyFactor', () => {
  it('is 0 for unknown, dry, and trace readings', () => {
    expect(rainAmountPenaltyFactor(undefined, undefined)).toBe(0);
    expect(rainAmountPenaltyFactor(0, 0)).toBe(0);
    expect(rainAmountPenaltyFactor(1, 1)).toBe(0);
    expect(rainAmountPenaltyFactor(0.4, 0.5)).toBe(0);
  });

  it('reaches 1 on a soaking or an all-day wet', () => {
    expect(rainAmountPenaltyFactor(12, 0)).toBe(1);
    expect(rainAmountPenaltyFactor(40, undefined)).toBe(1);
    expect(rainAmountPenaltyFactor(0, 8)).toBe(1);
    expect(rainAmountPenaltyFactor(undefined, 24)).toBe(1);
  });

  it('takes the worse of the two readings, not their average', () => {
    // A short violent burst: few wet hours, a lot of water.
    expect(rainAmountPenaltyFactor(12, 1)).toBe(1);
    // An all-day drizzle: little water, no dry stretch to use.
    expect(rainAmountPenaltyFactor(0.5, 8)).toBe(1);
  });

  it('ramps linearly between the thresholds', () => {
    expect(rainAmountPenaltyFactor(6.5, undefined)).toBeCloseTo(0.5, 5);
    expect(rainAmountPenaltyFactor(undefined, 4.5)).toBeCloseTo(0.5, 5);
  });

  it('works from either field alone', () => {
    expect(rainAmountPenaltyFactor(25, undefined)).toBe(1);
    expect(rainAmountPenaltyFactor(undefined, 0)).toBe(0);
  });
});

describe('windPenaltyFactor', () => {
  it('is 0 for calm and unknown wind, ramping to 1 in a gale', () => {
    expect(windPenaltyFactor(undefined)).toBe(0);
    expect(windPenaltyFactor(10)).toBe(0);
    expect(windPenaltyFactor(60)).toBe(1);
    expect(windPenaltyFactor(37.5)).toBeCloseTo(0.5, 5);
  });
});

describe('comfortTemp', () => {
  it('prefers feels-like, falling back to dry-bulb', () => {
    expect(comfortTemp(day({ tempMax: 20, apparentTempMax: 15 }))).toBe(15);
    expect(comfortTemp(day({ tempMax: 20 }))).toBe(20);
  });
});
