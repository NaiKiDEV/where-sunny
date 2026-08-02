import { describe, expect, it, vi } from 'vitest';
import { forecastHorizon, horizonDates } from '../dates/horizon';
import type { DateRange } from '../dates/range';
import {
  buildForecastUrl,
  chunkArray,
  fetchDailyForecasts,
  forecastDaysForRange,
  FORECAST_DAYS,
  MAX_FORECAST_DAYS,
} from './openMeteo';

const COORD_A = { lat: 54.687, lon: 25.28 };
const COORD_B = { lat: 55.7, lon: 21.13 };

function apiLocation(overrides: Record<string, unknown> = {}) {
  return {
    daily: {
      time: ['2026-07-10', '2026-07-11'],
      sunshine_duration: [30_000, 10_000],
      daylight_duration: [60_000, 60_000],
      cloud_cover_mean: [20, 80],
      precipitation_probability_max: [5, 60],
      precipitation_sum: [0, 14.2],
      precipitation_hours: [0, 9],
      temperature_2m_max: [24, 18],
      temperature_2m_min: [14, 11],
      weather_code: [1, 61],
      ...overrides,
    },
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('buildForecastUrl', () => {
  it('encodes coordinates as comma-separated lists with all daily vars', () => {
    const url = buildForecastUrl([COORD_A, COORD_B]);
    expect(url).toContain('latitude=54.687%2C55.700');
    expect(url).toContain('longitude=25.280%2C21.130');
    expect(url).toContain('sunshine_duration');
    expect(url).toContain('daylight_duration');
    expect(url).toContain('precipitation_sum');
    expect(url).toContain('precipitation_hours');
    expect(url).toContain('forecast_days=7');
    expect(url).toContain('timezone=auto');
  });

  it('encodes an explicit IANA timezone', () => {
    const url = buildForecastUrl([COORD_A], 7, 'Europe/Vilnius');
    expect(url).toContain('timezone=Europe%2FVilnius');
  });
});

describe('forecastDaysForRange', () => {
  const TODAY = '2026-08-01';

  it('keeps the 7-day baseline for a span that fits inside it', () => {
    // All four legacy presets land here, so they keep sharing one cached response.
    expect(forecastDaysForRange({ start: TODAY, end: TODAY }, TODAY)).toBe(FORECAST_DAYS);
    expect(forecastDaysForRange({ start: '2026-08-02', end: '2026-08-03' }, TODAY)).toBe(
      FORECAST_DAYS,
    );
    expect(forecastDaysForRange({ start: TODAY, end: '2026-08-07' }, TODAY)).toBe(FORECAST_DAYS);
  });

  it('widens to reach a span sitting late in the horizon', () => {
    // Starts on day 11 (index 10), runs 4 days, so the last day is day 14.
    expect(forecastDaysForRange({ start: '2026-08-11', end: '2026-08-14' }, TODAY)).toBe(14);
  });

  it('counts to the end of the span, not just to its start', () => {
    expect(forecastDaysForRange({ start: '2026-08-08', end: '2026-08-08' }, TODAY)).toBe(8);
    expect(forecastDaysForRange({ start: '2026-08-08', end: '2026-08-15' }, TODAY)).toBe(15);
  });

  it('caps at the API maximum for a span running past the horizon', () => {
    expect(forecastDaysForRange({ start: '2026-08-11', end: '2026-09-30' }, TODAY)).toBe(
      MAX_FORECAST_DAYS,
    );
    expect(forecastDaysForRange({ start: TODAY, end: '2027-08-01' }, TODAY)).toBe(MAX_FORECAST_DAYS);
  });

  it('measures from today for a span that already started', () => {
    // Began 4 days ago and runs to day 5; the days behind us are not requested.
    expect(forecastDaysForRange({ start: '2026-07-28', end: '2026-08-12' }, TODAY)).toBe(12);
  });

  it('stays at the baseline for a span entirely in the past', () => {
    expect(forecastDaysForRange({ start: '2026-07-10', end: '2026-07-31' }, TODAY)).toBe(
      FORECAST_DAYS,
    );
  });

  it('crosses a year boundary', () => {
    expect(forecastDaysForRange({ start: '2027-01-05', end: '2027-01-08' }, '2026-12-28')).toBe(12);
  });

  // The regression this whole helper exists for: a range in the day 8-16 band
  // fetched at 7 days scores against dates the payload never held, so the place
  // silently vanishes from the results instead of failing visibly.
  it('requests enough days to cover every date the scorer will look for', () => {
    const ranges: DateRange[] = [
      { start: TODAY, end: TODAY },
      { start: '2026-08-02', end: '2026-08-03' },
      { start: '2026-08-08', end: '2026-08-08' },
      { start: '2026-08-11', end: '2026-08-14' },
      { start: '2026-08-14', end: '2026-08-16' },
      { start: '2026-07-28', end: '2026-08-12' },
      { start: '2026-08-10', end: '2026-09-30' },
    ];
    for (const range of ranges) {
      const fetched = forecastHorizon(TODAY, forecastDaysForRange(range, TODAY));
      const scored = horizonDates(range, TODAY);
      expect(scored.length).toBeGreaterThan(0);
      for (const date of scored) {
        expect(date >= fetched.start && date <= fetched.end).toBe(true);
      }
    }
  });
});

describe('chunkArray', () => {
  it('splits into batches of the given size', () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkArray([], 100)).toEqual([]);
  });
});

describe('fetchDailyForecasts', () => {
  it('requests forecasts aggregated on the requester timezone, not timezone=auto', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse([apiLocation()]));
    await fetchDailyForecasts([COORD_A], { fetchImpl });
    const url = fetchImpl.mock.calls[0][0] as string;
    expect(url).not.toContain('timezone=auto');
    expect(new URL(url).searchParams.get('timezone')).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
  });

  it('returns forecasts in input order and maps fields', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse([apiLocation(), apiLocation()]));
    const result = await fetchDailyForecasts([COORD_A, COORD_B], { fetchImpl });
    expect(result).toHaveLength(2);
    expect(result[0][0]).toEqual({
      date: '2026-07-10',
      sunshineDuration: 30_000,
      daylightDuration: 60_000,
      cloudCoverMean: 20,
      precipProbMax: 5,
      precipSum: 0,
      precipHours: 0,
      tempMax: 24,
      tempMin: 14,
      weatherCode: 1,
    });
    expect(result[0][1]).toMatchObject({ precipSum: 14.2, precipHours: 9 });
  });

  it('leaves rain amount undefined when the response omits it', async () => {
    // Open-Meteo can return nulls for a variable; a gap must stay a gap so the
    // scorer falls back to probability instead of reading it as a dry day.
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse([apiLocation({ precipitation_sum: [null, null], precipitation_hours: undefined })]),
    );
    const result = await fetchDailyForecasts([COORD_A], { fetchImpl });
    expect(result[0][0].precipSum).toBeUndefined();
    expect(result[0][0].precipHours).toBeUndefined();
  });

  it('normalizes a single-location object response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(apiLocation()));
    const result = await fetchDailyForecasts([COORD_A], { fetchImpl });
    expect(result).toHaveLength(1);
    expect(result[0]).toHaveLength(2);
  });

  it('estimates missing sunshine from cloud cover', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse([apiLocation({ sunshine_duration: [null, null] })]));
    const result = await fetchDailyForecasts([COORD_A], { fetchImpl });
    // daylight 60000 * (1 - 20/100) = 48000
    expect(result[0][0].sunshineDuration).toBe(48_000);
  });

  it('splits many coordinates into batches', async () => {
    const coords = Array.from({ length: 5 }, (_, i) => ({ lat: 50 + i, lon: 10 + i }));
    const fetchImpl = vi.fn((url: string) => {
      const count = new URL(url).searchParams.get('latitude')!.split(',').length;
      return Promise.resolve(jsonResponse(Array.from({ length: count }, () => apiLocation())));
    });
    const result = await fetchDailyForecasts(coords, { fetchImpl: fetchImpl as typeof fetch, batchSize: 2 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(result).toHaveLength(5);
  });

  it('retries a failed chunk once, then succeeds', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: true }, 500))
      .mockResolvedValueOnce(jsonResponse([apiLocation()]));
    const result = await fetchDailyForecasts([COORD_A], { fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(1);
  });

  it('throws after the retry also fails and no batch succeeded', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: true }, 429));
    await expect(fetchDailyForecasts([COORD_A], { fetchImpl })).rejects.toThrow(/HTTP 429/);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('keeps successful batches when another batch fails, preserving index alignment', async () => {
    const coords = [
      { lat: 50, lon: 10 },
      { lat: 51, lon: 11 },
      { lat: 52, lon: 12 },
    ];
    const fetchImpl = vi.fn((url: string) => {
      const lats = new URL(url).searchParams.get('latitude')!;
      if (lats.startsWith('50')) return Promise.resolve(jsonResponse({ error: true }, 500));
      const count = lats.split(',').length;
      return Promise.resolve(jsonResponse(Array.from({ length: count }, () => apiLocation())));
    });
    const result = await fetchDailyForecasts(coords, { fetchImpl: fetchImpl as typeof fetch, batchSize: 2 });
    expect(result).toHaveLength(3);
    expect(result[0]).toEqual([]); // failed batch → empty placeholders
    expect(result[1]).toEqual([]);
    expect(result[2].length).toBeGreaterThan(0); // surviving batch intact
  });

  it('throws when the location count does not match', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse([apiLocation()])));
    await expect(fetchDailyForecasts([COORD_A, COORD_B], { fetchImpl })).rejects.toThrow(
      /returned 1 locations for 2/,
    );
  });
});
