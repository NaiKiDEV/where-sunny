import { describe, expect, it } from 'vitest';
import { temperatureTrend } from './trend';

describe('temperatureTrend', () => {
  it('reports cooling to the farthest temperature and its distance', () => {
    const trend = temperatureTrend([
      { distanceKm: 8, tempC: 18 },
      { distanceKm: 40, tempC: 11 },
    ]);
    expect(trend).toEqual({ direction: 'cooling', toTempC: 11, distanceKm: 40 });
  });

  it('reports warming when it gets hotter ahead', () => {
    const trend = temperatureTrend([
      { distanceKm: 10, tempC: 12 },
      { distanceKm: 30, tempC: 20 },
    ]);
    expect(trend).toEqual({ direction: 'warming', toTempC: 20, distanceKm: 30 });
  });

  it('uses nearest and farthest, sorting by distance', () => {
    const trend = temperatureTrend([
      { distanceKm: 40, tempC: 8 },
      { distanceKm: 8, tempC: 16 },
      { distanceKm: 20, tempC: 12 },
    ]);
    expect(trend).toEqual({ direction: 'cooling', toTempC: 8, distanceKm: 40 });
  });

  it('returns null when the change is under the threshold', () => {
    expect(
      temperatureTrend([
        { distanceKm: 8, tempC: 18 },
        { distanceKm: 40, tempC: 16 },
      ]),
    ).toBeNull();
  });

  it('returns null when fewer than two samples have data', () => {
    expect(
      temperatureTrend([
        { distanceKm: 8, tempC: null },
        { distanceKm: 40, tempC: 11 },
      ]),
    ).toBeNull();
  });

  it('ignores null samples when picking near/far', () => {
    const trend = temperatureTrend([
      { distanceKm: 8, tempC: 18 },
      { distanceKm: 20, tempC: null },
      { distanceKm: 40, tempC: 10 },
    ]);
    expect(trend).toEqual({ direction: 'cooling', toTempC: 10, distanceKm: 40 });
  });

  it('returns null for empty input', () => {
    expect(temperatureTrend([])).toBeNull();
  });
});
