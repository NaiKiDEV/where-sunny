import type { LatLon } from '../types';
import { FORECAST_DAYS, systemTimeZone } from './openMeteo';

const API_BASE = 'https://api.open-meteo.com/v1/forecast';
const HOURLY_VARS = ['temperature_2m', 'cloud_cover', 'precipitation_probability', 'is_day'] as const;

export interface HourPoint {
  date: string; // YYYY-MM-DD
  hour: number; // 0–23
  temp: number;
  cloud: number; // 0–100
  precipProb: number; // 0–100
  isDay: boolean;
}

/**
 * How bright one hour is, on the 0-100 scale the score ramp reads (see
 * lib/scoreColor.ts) - the height and colour of one bar in the hour strip
 * (design node ibxA4 "Hour Bars", whose fills are $score-0 through $score-4).
 *
 * This is a clearness reading, NOT the day score in miniature: it knows only
 * whether the sun is up and how much cloud is in the way. The daily model
 * weighs warmth, rain and wind too, none of which the hourly fetch carries.
 * Night is 0 rather than "no data" because a dark hour genuinely offers no
 * sun, which is exactly what an empty bar says.
 */
export function hourBrightness(point: HourPoint): number {
  if (!point.isDay) return 0;
  return Math.round(100 - Math.min(100, Math.max(0, point.cloud)));
}

interface OpenMeteoHourly {
  time?: string[];
  temperature_2m?: (number | null)[];
  cloud_cover?: (number | null)[];
  precipitation_probability?: (number | null)[];
  is_day?: (number | null)[];
}

export interface FetchHourlyOptions {
  fetchImpl?: typeof fetch;
  days?: number;
  timezone?: string;
}

export function buildHourlyUrl(coord: LatLon, days = FORECAST_DAYS, timezone = 'auto'): string {
  const params = new URLSearchParams({
    latitude: coord.lat.toFixed(3),
    longitude: coord.lon.toFixed(3),
    hourly: HOURLY_VARS.join(','),
    forecast_days: String(days),
    timezone,
  });
  return `${API_BASE}?${params}`;
}

export function parseHourlyResponse(json: unknown): HourPoint[] {
  const hourly = ((json as { hourly?: OpenMeteoHourly }).hourly ?? {}) as OpenMeteoHourly;
  const time = hourly.time ?? [];
  const points: HourPoint[] = [];
  for (let i = 0; i < time.length; i++) {
    points.push({
      date: time[i].slice(0, 10),
      hour: Number(time[i].slice(11, 13)),
      temp: hourly.temperature_2m?.[i] ?? 15,
      cloud: hourly.cloud_cover?.[i] ?? 50,
      precipProb: hourly.precipitation_probability?.[i] ?? 0,
      isDay: (hourly.is_day?.[i] ?? 0) === 1,
    });
  }
  return points;
}

export async function fetchHourly(coord: LatLon, options: FetchHourlyOptions = {}): Promise<HourPoint[]> {
  const { fetchImpl = fetch, days = FORECAST_DAYS, timezone = systemTimeZone() } = options;
  const res = await fetchImpl(buildHourlyUrl(coord, days, timezone));
  if (!res.ok) throw new Error(`Hourly forecast request failed: HTTP ${res.status}`);
  return parseHourlyResponse(await res.json());
}

/** Look-ahead default horizon: the road-ahead sampler only needs today's hours. */
const AHEAD_FORECAST_DAYS = 1;

/** Driving-relevant hourly variables sampled along the road ahead. */
export const AHEAD_HOURLY_VARS = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation',
  'precipitation_probability',
  'weather_code',
  'wind_speed_10m',
  'wind_gusts_10m',
  'visibility',
  'is_day',
] as const;

export interface AheadHour {
  time: string; // ISO local datetime as returned
  temp: number; // degC (temperature_2m)
  feelsLike: number; // degC (apparent_temperature) - for the arrival glance
  precipMm: number; // mm (precipitation)
  precipProb: number; // 0–100 (precipitation_probability)
  weatherCode: number; // WMO
  windKmh: number; // wind_speed_10m
  gustKmh: number; // wind_gusts_10m
  visibilityM: number; // metres
  isDay: boolean; // is_day === 1
}

interface OpenMeteoAheadHourly {
  time?: string[];
  temperature_2m?: (number | null)[];
  apparent_temperature?: (number | null)[];
  precipitation?: (number | null)[];
  precipitation_probability?: (number | null)[];
  weather_code?: (number | null)[];
  wind_speed_10m?: (number | null)[];
  wind_gusts_10m?: (number | null)[];
  visibility?: (number | null)[];
  is_day?: (number | null)[];
}

/** Multi-location hourly URL (comma-separated coords), default 1 forecast day, timezone=auto (per-location local). */
export function buildHourlyAheadUrl(coords: LatLon[], days = AHEAD_FORECAST_DAYS, timezone = 'auto'): string {
  const params = new URLSearchParams({
    latitude: coords.map((c) => c.lat.toFixed(3)).join(','),
    longitude: coords.map((c) => c.lon.toFixed(3)).join(','),
    hourly: AHEAD_HOURLY_VARS.join(','),
    forecast_days: String(days),
    timezone,
  });
  return `${API_BASE}?${params}`;
}

function parseAheadLocation(hourly: OpenMeteoAheadHourly): AheadHour[] {
  const time = hourly.time ?? [];
  const hours: AheadHour[] = [];
  for (let i = 0; i < time.length; i++) {
    hours.push({
      time: time[i],
      temp: hourly.temperature_2m?.[i] ?? 15,
      feelsLike: hourly.apparent_temperature?.[i] ?? hourly.temperature_2m?.[i] ?? 15,
      precipMm: hourly.precipitation?.[i] ?? 0,
      precipProb: hourly.precipitation_probability?.[i] ?? 0,
      weatherCode: hourly.weather_code?.[i] ?? 3,
      windKmh: hourly.wind_speed_10m?.[i] ?? 0,
      gustKmh: hourly.wind_gusts_10m?.[i] ?? 0,
      visibilityM: hourly.visibility?.[i] ?? 24140,
      isDay: (hourly.is_day?.[i] ?? 0) === 1,
    });
  }
  return hours;
}

/** Parse the multi-location response into per-location hour arrays; pads/truncates to `count`. */
export function parseHourlyAhead(json: unknown, count: number): AheadHour[][] {
  const locations = (Array.isArray(json) ? json : [json]) as { hourly?: OpenMeteoAheadHourly }[];
  return Array.from({ length: count }, (_, i) => parseAheadLocation(locations[i]?.hourly ?? {}));
}

/** Fetch hourly driving vars for several look-ahead points in ONE request. Default days=1. Throws on non-OK HTTP. */
export async function fetchHourlyAhead(
  coords: LatLon[],
  options: FetchHourlyOptions = {},
): Promise<AheadHour[][]> {
  const { fetchImpl = fetch, days = AHEAD_FORECAST_DAYS, timezone = systemTimeZone() } = options;
  if (coords.length === 0) return [];
  const res = await fetchImpl(buildHourlyAheadUrl(coords, days, timezone));
  if (!res.ok) throw new Error(`Hourly ahead request failed: HTTP ${res.status}`);
  return parseHourlyAhead(await res.json(), coords.length);
}
