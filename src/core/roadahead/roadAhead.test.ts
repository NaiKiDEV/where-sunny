import { describe, expect, it } from 'vitest';
import type { AheadHour } from '../weather/hourly';
import { roadAheadFlags, type RoadSample } from './roadAhead';

/** A clear, dry, mild daytime hour; override only the fields under test. */
function hour(overrides: Partial<AheadHour> = {}): AheadHour {
  return {
    time: '2026-07-11T12:00',
    temp: 18,
    feelsLike: 18,
    precipMm: 0,
    precipProb: 0,
    weatherCode: 0,
    windKmh: 8,
    gustKmh: 15,
    visibilityM: 24140,
    isDay: true,
    ...overrides,
  };
}

function sample(distanceKm: number, overrides?: Partial<AheadHour>): RoadSample {
  return { distanceKm, hour: hour(overrides) };
}

describe('roadAheadFlags', () => {
  it('flags rain from a rain weather code at its distance', () => {
    expect(roadAheadFlags([sample(20, { weatherCode: 61 })])).toEqual([{ kind: 'rain', distanceKm: 20 }]);
  });

  it('keeps the nearest distance when a kind fires at multiple points', () => {
    const flags = roadAheadFlags([
      sample(40, { weatherCode: 61 }),
      sample(15, { weatherCode: 63 }),
      sample(30, { weatherCode: 65 }),
    ]);
    expect(flags).toEqual([{ kind: 'rain', distanceKm: 15 }]);
  });

  it('fires ice near freezing and wet, ranked ahead of rain', () => {
    const flags = roadAheadFlags([sample(10, { temp: 1, precipProb: 60, weatherCode: 61 })]);
    expect(flags[0]).toEqual({ kind: 'ice', distanceKm: 10 });
    expect(flags.map((f) => f.kind)).toEqual(['ice', 'rain']);
  });

  it('fires snow from a snow weather code', () => {
    expect(roadAheadFlags([sample(12, { weatherCode: 75 })])).toEqual([{ kind: 'snow', distanceKm: 12 }]);
  });

  it('fires fog from low visibility', () => {
    expect(roadAheadFlags([sample(8, { visibilityM: 1500 })])).toEqual([{ kind: 'fog', distanceKm: 8 }]);
  });

  it('fires gusty from strong gusts', () => {
    expect(roadAheadFlags([sample(25, { gustKmh: 60 })])).toEqual([{ kind: 'gusty', distanceKm: 25 }]);
  });

  it('skips samples with no hour data', () => {
    const flags = roadAheadFlags([
      { distanceKm: 5, hour: null },
      sample(18, { weatherCode: 61 }),
    ]);
    expect(flags).toEqual([{ kind: 'rain', distanceKm: 18 }]);
  });

  it('returns [] when the road ahead is all clear', () => {
    expect(roadAheadFlags([sample(10), sample(20), sample(40)])).toEqual([]);
  });

  it('returns [] for empty input', () => {
    expect(roadAheadFlags([])).toEqual([]);
  });

  it('returns at most two flags in priority order', () => {
    const flags = roadAheadFlags([
      sample(30, { gustKmh: 60 }), // gusty (lowest priority)
      sample(20, { visibilityM: 1000 }), // fog
      sample(15, { weatherCode: 75 }), // snow
      sample(10, { temp: 0, precipProb: 70 }), // ice (highest priority)
    ]);
    expect(flags).toHaveLength(2);
    expect(flags.map((f) => f.kind)).toEqual(['ice', 'snow']);
  });
});
