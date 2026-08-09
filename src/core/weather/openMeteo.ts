import type { DateRange } from '../dates/range';
import { daysUntilRangeStart, rangeLengthDays } from '../dates/range';
import type { DayForecast, LatLon, PlaceForecast } from '../types';

export const FORECAST_DAYS = 7;

export const MAX_FORECAST_DAYS = 16;
const API_BASE = 'https://api.open-meteo.com/v1/forecast';
const BATCH_SIZE = 100;
const MAX_ATTEMPTS = 2;

export const DAILY_VARS = [
  'sunshine_duration',
  'daylight_duration',
  'cloud_cover_mean',
  'precipitation_probability_max',
  'precipitation_sum',
  'precipitation_hours',
  'temperature_2m_max',
  'temperature_2m_min',
  'weather_code',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'uv_index_max',
  'wind_speed_10m_max',
] as const;


export const PLACE_DAILY_VARS = [
  ...DAILY_VARS,
  'snowfall_sum',
  'snow_depth_max',
  'sunrise',
  'sunset',
] as const;

export interface OpenMeteoDaily {
  time?: string[];
  sunshine_duration?: (number | null)[];
  daylight_duration?: (number | null)[];
  cloud_cover_mean?: (number | null)[];
  precipitation_probability_max?: (number | null)[];
  precipitation_sum?: (number | null)[];
  precipitation_hours?: (number | null)[];
  temperature_2m_max?: (number | null)[];
  temperature_2m_min?: (number | null)[];
  weather_code?: (number | null)[];
  apparent_temperature_max?: (number | null)[];
  apparent_temperature_min?: (number | null)[];
  uv_index_max?: (number | null)[];
  wind_speed_10m_max?: (number | null)[];
  snowfall_sum?: (number | null)[];
  snow_depth_max?: (number | null)[];
  
  sunrise?: (string | null)[];
  sunset?: (string | null)[];
}

interface OpenMeteoLocation {
  daily?: OpenMeteoDaily;
  timezone?: string;
  utc_offset_seconds?: number;
}

export interface FetchForecastOptions {
  fetchImpl?: typeof fetch;
  days?: number;
  batchSize?: number;
  timezone?: string;
}


function clampForecastDays(days: number): number {
  return Math.min(Math.max(1, Math.round(days)), MAX_FORECAST_DAYS);
}


export function forecastDaysForRange(range: DateRange, todayIso: string): number {
  const needed = daysUntilRangeStart(range, todayIso) + rangeLengthDays(range);
  return Math.min(Math.max(needed, FORECAST_DAYS), MAX_FORECAST_DAYS);
}


export function systemTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto';
  } catch {
    return 'auto';
  }
}

export function buildForecastUrl(coords: LatLon[], days = FORECAST_DAYS, timezone = 'auto'): string {
  const params = new URLSearchParams({
    latitude: coords.map((c) => c.lat.toFixed(3)).join(','),
    longitude: coords.map((c) => c.lon.toFixed(3)).join(','),
    daily: DAILY_VARS.join(','),
    forecast_days: String(clampForecastDays(days)),
    timezone,
  });
  return `${API_BASE}?${params}`;
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}


function optionalNum(value: number | null | undefined): number | undefined {
  return typeof value === 'number' ? value : undefined;
}


function optionalStr(value: string | null | undefined): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}


const PUBLISHED_MARKERS = [
  'sunshine_duration',
  'cloud_cover_mean',
  'precipitation_probability_max',
  'temperature_2m_max',
  'temperature_2m_min',
  'weather_code',
] as const;


function isPublished(daily: OpenMeteoDaily, i: number): boolean {
  return PUBLISHED_MARKERS.some((key) => typeof daily[key]?.[i] === 'number');
}


function publishedLength(daily: OpenMeteoDaily, total: number): number {
  let end = total;
  while (end > 0 && !isPublished(daily, end - 1)) end--;
  return end;
}


export function mapDaily(daily: OpenMeteoDaily): DayForecast[] {
  const time = daily.time ?? [];
  const published = publishedLength(daily, time.length);
  const days: DayForecast[] = [];
  for (let i = 0; i < published; i++) {
    const daylight = daily.daylight_duration?.[i] ?? 0;
    const cloud = daily.cloud_cover_mean?.[i] ?? 50;
    
    
    const sunshine = daily.sunshine_duration?.[i] ?? Math.max(0, daylight * (1 - cloud / 100));
    days.push({
      date: time[i],
      sunshineDuration: sunshine,
      daylightDuration: daylight,
      cloudCoverMean: cloud,
      precipProbMax: daily.precipitation_probability_max?.[i] ?? 0,
      tempMax: daily.temperature_2m_max?.[i] ?? 15,
      tempMin: daily.temperature_2m_min?.[i] ?? 8,
      weatherCode: daily.weather_code?.[i] ?? 3,
      apparentTempMax: optionalNum(daily.apparent_temperature_max?.[i]),
      apparentTempMin: optionalNum(daily.apparent_temperature_min?.[i]),
      uvIndexMax: optionalNum(daily.uv_index_max?.[i]),
      windMax: optionalNum(daily.wind_speed_10m_max?.[i]),
      precipSum: optionalNum(daily.precipitation_sum?.[i]),
      precipHours: optionalNum(daily.precipitation_hours?.[i]),
      snowfallSum: optionalNum(daily.snowfall_sum?.[i]),
      snowDepthMax: optionalNum(daily.snow_depth_max?.[i]),
      sunrise: optionalStr(daily.sunrise?.[i]),
      sunset: optionalStr(daily.sunset?.[i]),
    });
  }
  return days;
}

async function fetchChunk(
  coords: LatLon[],
  days: number,
  timezone: string,
  fetchImpl: typeof fetch,
  attempt = 1,
): Promise<DayForecast[][]> {
  try {
    const res = await fetchImpl(buildForecastUrl(coords, days, timezone));
    if (!res.ok) throw new Error(`Open-Meteo request failed: HTTP ${res.status}`);
    const json: unknown = await res.json();
    const locations = (Array.isArray(json) ? json : [json]) as OpenMeteoLocation[];
    if (locations.length !== coords.length) {
      throw new Error(`Open-Meteo returned ${locations.length} locations for ${coords.length} coordinates`);
    }
    return locations.map((loc) => mapDaily(loc.daily ?? {}));
  } catch (err) {
    if (attempt < MAX_ATTEMPTS) return fetchChunk(coords, days, timezone, fetchImpl, attempt + 1);
    throw err instanceof Error ? err : new Error(String(err));
  }
}


export async function fetchDailyForecasts(
  coords: LatLon[],
  options: FetchForecastOptions = {},
): Promise<DayForecast[][]> {
  const {
    fetchImpl = fetch,
    days = FORECAST_DAYS,
    batchSize = BATCH_SIZE,
    timezone = systemTimeZone(),
  } = options;
  if (coords.length === 0) return [];
  const chunks = chunkArray(coords, batchSize);
  const settled = await Promise.allSettled(
    chunks.map((chunk) => fetchChunk(chunk, days, timezone, fetchImpl)),
  );
  const firstFailure = settled.find((s) => s.status === 'rejected');
  if (firstFailure && settled.every((s) => s.status === 'rejected')) {
    throw (firstFailure as PromiseRejectedResult).reason;
  }
  return settled.flatMap((s, i) =>
    s.status === 'fulfilled' ? s.value : chunks[i].map(() => [] as DayForecast[]),
  );
}

export interface FetchPlaceForecastOptions {
  fetchImpl?: typeof fetch;
  
  forecastDays?: number;
  timezone?: string;
}

export function buildPlaceForecastUrl(coord: LatLon, days = FORECAST_DAYS, timezone = 'auto'): string {
  const params = new URLSearchParams({
    latitude: coord.lat.toFixed(3),
    longitude: coord.lon.toFixed(3),
    daily: PLACE_DAILY_VARS.join(','),
    forecast_days: String(clampForecastDays(days)),
    timezone,
  });
  return `${API_BASE}?${params}`;
}


export async function fetchPlaceForecast(
  coord: LatLon,
  options: FetchPlaceForecastOptions = {},
  attempt = 1,
): Promise<PlaceForecast> {
  const { fetchImpl = fetch, forecastDays = FORECAST_DAYS, timezone = 'auto' } = options;
  try {
    const res = await fetchImpl(buildPlaceForecastUrl(coord, forecastDays, timezone));
    if (!res.ok) throw new Error(`Open-Meteo request failed: HTTP ${res.status}`);
    const json: unknown = await res.json();
    const loc = (Array.isArray(json) ? json[0] : json) as OpenMeteoLocation | undefined;
    if (!loc) throw new Error('Open-Meteo returned no location');
    return {
      days: mapDaily(loc.daily ?? {}),
      timezone: loc.timezone ?? (timezone === 'auto' ? systemTimeZone() : timezone),
      utcOffsetSeconds: optionalNum(loc.utc_offset_seconds),
    };
  } catch (err) {
    if (attempt < MAX_ATTEMPTS) return fetchPlaceForecast(coord, options, attempt + 1);
    throw err instanceof Error ? err : new Error(String(err));
  }
}
