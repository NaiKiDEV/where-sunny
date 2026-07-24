import { describe, expect, it } from 'vitest';
import {
  AHEAD_HOURLY_VARS,
  buildHourlyAheadUrl,
  buildHourlyUrl,
  fetchHourlyAhead,
  parseHourlyAhead,
  parseHourlyResponse,
} from './hourly';

describe('buildHourlyUrl', () => {
  it('requests the hourly variables for one coordinate', () => {
    const url = buildHourlyUrl({ lat: 54.687, lon: 25.28 }, 7, 'Europe/Vilnius');
    expect(url).toContain('hourly=temperature_2m%2Ccloud_cover%2Cprecipitation_probability%2Cis_day');
    expect(url).toContain('forecast_days=7');
  });
});

describe('parseHourlyResponse', () => {
  it('maps hourly arrays to points with date and hour split out', () => {
    const points = parseHourlyResponse({
      hourly: {
        time: ['2026-07-11T00:00', '2026-07-11T13:00'],
        temperature_2m: [12, 24],
        cloud_cover: [90, 10],
        precipitation_probability: [5, 0],
        is_day: [0, 1],
      },
    });
    expect(points).toHaveLength(2);
    expect(points[0]).toEqual({
      date: '2026-07-11',
      hour: 0,
      temp: 12,
      cloud: 90,
      precipProb: 5,
      isDay: false,
    });
    expect(points[1].hour).toBe(13);
    expect(points[1].isDay).toBe(true);
  });

  it('handles nulls and missing arrays with defaults', () => {
    const points = parseHourlyResponse({
      hourly: { time: ['2026-07-11T06:00'], cloud_cover: [null] },
    });
    expect(points[0].cloud).toBe(50);
    expect(points[0].precipProb).toBe(0);
    expect(points[0].isDay).toBe(false);
  });

  it('returns empty for a malformed response', () => {
    expect(parseHourlyResponse({})).toEqual([]);
  });
});

describe('buildHourlyAheadUrl', () => {
  it('requests all driving vars for comma-joined coords with a 1-day horizon', () => {
    const url = buildHourlyAheadUrl(
      [
        { lat: 54.687, lon: 25.28 },
        { lat: 48.0, lon: 2.0 },
      ],
      1,
      'Europe/Vilnius',
    );
    expect(url).toContain(`hourly=${encodeURIComponent(AHEAD_HOURLY_VARS.join(','))}`);
    expect(url).toContain('latitude=54.687%2C48.000');
    expect(url).toContain('longitude=25.280%2C2.000');
    expect(url).toContain('forecast_days=1');
  });

  it('defaults to a 1-day horizon and timezone=auto', () => {
    const url = buildHourlyAheadUrl([{ lat: 54.687, lon: 25.28 }]);
    expect(url).toContain('forecast_days=1');
    expect(url).toContain('timezone=auto');
  });
});

describe('parseHourlyAhead', () => {
  it('maps a 2-location fixture to per-location hour arrays', () => {
    const result = parseHourlyAhead(
      [
        {
          hourly: {
            time: ['2026-07-11T00:00', '2026-07-11T13:00'],
            temperature_2m: [1, 24],
            apparent_temperature: [-1, 27],
            precipitation: [0.4, 0],
            precipitation_probability: [80, 5],
            weather_code: [61, 1],
            wind_speed_10m: [12, 6],
            wind_gusts_10m: [55, 20],
            visibility: [1500, 24000],
            is_day: [0, 1],
          },
        },
        {
          hourly: {
            time: ['2026-07-11T00:00'],
            temperature_2m: [10],
            precipitation: [0],
            precipitation_probability: [0],
            weather_code: [0],
            wind_speed_10m: [3],
            wind_gusts_10m: [8],
            visibility: [30000],
            is_day: [1],
          },
        },
      ],
      2,
    );
    expect(result).toHaveLength(2);
    expect(result[0]).toHaveLength(2);
    expect(result[0][0]).toEqual({
      time: '2026-07-11T00:00',
      temp: 1,
      feelsLike: -1,
      precipMm: 0.4,
      precipProb: 80,
      weatherCode: 61,
      windKmh: 12,
      gustKmh: 55,
      visibilityM: 1500,
      isDay: false,
    });
    expect(result[0][1].isDay).toBe(true);
    expect(result[1][0].temp).toBe(10);
  });

  it('coerces null cells to sensible driving defaults', () => {
    const [hours] = parseHourlyAhead(
      [
        {
          hourly: {
            time: ['2026-07-11T06:00'],
            temperature_2m: [null],
            apparent_temperature: [null],
            precipitation: [null],
            precipitation_probability: [null],
            weather_code: [null],
            wind_speed_10m: [null],
            wind_gusts_10m: [null],
            visibility: [null],
            is_day: [null],
          },
        },
      ],
      1,
    );
    expect(hours[0]).toEqual({
      time: '2026-07-11T06:00',
      temp: 15,
      feelsLike: 15,
      precipMm: 0,
      precipProb: 0,
      weatherCode: 3,
      windKmh: 0,
      gustKmh: 0,
      visibilityM: 24140,
      isDay: false,
    });
  });

  it('pads to `count` when the response has fewer locations', () => {
    const result = parseHourlyAhead([{ hourly: { time: ['2026-07-11T00:00'] } }], 2);
    expect(result).toHaveLength(2);
    expect(result[1]).toEqual([]);
  });

  it('truncates to `count` when the response has more locations', () => {
    const result = parseHourlyAhead(
      [
        { hourly: { time: ['2026-07-11T00:00'] } },
        { hourly: { time: ['2026-07-11T00:00'] } },
        { hourly: { time: ['2026-07-11T00:00'] } },
      ],
      2,
    );
    expect(result).toHaveLength(2);
  });

  it('treats a single-object (non-array) response as one location', () => {
    const result = parseHourlyAhead({ hourly: { time: ['2026-07-11T00:00'], temperature_2m: [7] } }, 1);
    expect(result).toHaveLength(1);
    expect(result[0][0].temp).toBe(7);
  });
});

describe('fetchHourlyAhead', () => {
  it('returns [] without a request for no coordinates', async () => {
    const fetchImpl = (() => {
      throw new Error('should not be called');
    }) as unknown as typeof fetch;
    expect(await fetchHourlyAhead([], { fetchImpl })).toEqual([]);
  });

  it('parses an OK response into per-location hour arrays', async () => {
    const fetchImpl = (async () => ({
      ok: true,
      json: async () => [
        { hourly: { time: ['2026-07-11T00:00'], temperature_2m: [4] } },
        { hourly: { time: ['2026-07-11T00:00'], temperature_2m: [9] } },
      ],
    })) as unknown as typeof fetch;
    const result = await fetchHourlyAhead(
      [
        { lat: 54.687, lon: 25.28 },
        { lat: 48.0, lon: 2.0 },
      ],
      { fetchImpl },
    );
    expect(result).toHaveLength(2);
    expect(result[0][0].temp).toBe(4);
    expect(result[1][0].temp).toBe(9);
  });

  it('throws on a non-OK HTTP status', async () => {
    const fetchImpl = (async () => ({ ok: false, status: 503 })) as unknown as typeof fetch;
    await expect(fetchHourlyAhead([{ lat: 54.687, lon: 25.28 }], { fetchImpl })).rejects.toThrow('HTTP 503');
  });
});
