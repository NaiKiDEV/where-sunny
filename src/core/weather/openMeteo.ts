import type { DateRange } from '../dates/range';
import { daysUntilRangeStart, rangeLengthDays } from '../dates/range';
import type { DayForecast, LatLon, PlaceForecast } from '../types';

export const FORECAST_DAYS = 7;
/** Open-Meteo free-tier maximum forecast horizon. */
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

/**
 * Daily variables for the single-place path: everything the grid requests plus
 * snow and the sun times. Kept off DAILY_VARS so the batch/grid request shape
 * stays unchanged - only an opened place detail shows these.
 */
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
  // ISO local timestamps, not numbers - see optionalStr in mapDaily.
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

/** Keep `forecast_days` inside what the API accepts, whatever a caller passes. */
function clampForecastDays(days: number): number {
  return Math.min(Math.max(1, Math.round(days)), MAX_FORECAST_DAYS);
}

/**
 * How many forecast days to request so a travel span is fully covered.
 *
 * `daysUntilRangeStart + rangeLengthDays` is the 1-based index of the span's
 * last day counted from today, which is exactly the horizon `horizonDates`
 * needs; a span that already started counts from today because the leading
 * days are behind us. Floored at FORECAST_DAYS so the legacy presets (all
 * within a week) keep sharing one cached response instead of refetching on
 * every preset switch, and capped at the API's own MAX_FORECAST_DAYS.
 *
 * Getting this wrong is invisible: a 7-day response scored against day 10-16
 * dates matches nothing, and the place drops out of the results with no error.
 */
export function forecastDaysForRange(range: DateRange, todayIso: string): number {
  const needed = daysUntilRangeStart(range, todayIso) + rangeLengthDays(range);
  return Math.min(Math.max(needed, FORECAST_DAYS), MAX_FORECAST_DAYS);
}

/**
 * The requester's IANA timezone. All forecasts are aggregated on this one
 * calendar so daily date strings always match the dates `windowDates`
 * derives from the local clock. With `timezone=auto` (destination-local),
 * places east of the user disappear from results near midnight because their
 * "today" is already the user's "tomorrow".
 */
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

/** Coerce Open-Meteo's `number | null | undefined` cells to `number | undefined`. */
function optionalNum(value: number | null | undefined): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

/** As optionalNum, for the ISO-string dailies (sunrise/sunset). */
function optionalStr(value: string | null | undefined): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

/**
 * The variables that tell us a forecast day is genuinely published: exactly the
 * ones `mapDaily` would otherwise have to invent a value for.
 *
 * Pointedly excludes `daylight_duration`, `uv_index_max` and
 * `precipitation_hours`. Those are astronomical or climatological, so the API
 * fills them in for the unpublished tail day as well - keying the check on them
 * would mean never detecting one.
 */
const PUBLISHED_MARKERS = [
  'sunshine_duration',
  'cloud_cover_mean',
  'precipitation_probability_max',
  'temperature_2m_max',
  'temperature_2m_min',
  'weather_code',
] as const;

/**
 * Has the API published anything for day `i`, or only reserved its slot?
 *
 * One real reading is enough. A day with cloud cover but no sunshine is a real
 * day, and the cloud-derived sunshine estimate below exists precisely to keep
 * such days rankable - only a day with nothing scoreable at all is unpublished.
 */
function isPublished(daily: OpenMeteoDaily, i: number): boolean {
  return PUBLISHED_MARKERS.some((key) => typeof daily[key]?.[i] === 'number');
}

/**
 * How many leading days to keep: the length with the unpublished tail removed.
 *
 * Trailing only, by design. Open-Meteo reserves the final day's `time` entry
 * before publishing its values, so the unpublished run is always at the end and
 * always fills in later the same day. A null day in the *middle* is a different
 * animal - a genuinely malformed response - and is kept, hard defaults and all:
 * deleting it would hide the anomaly and shift every later day's position, for
 * a case that has never been observed.
 */
function publishedLength(daily: OpenMeteoDaily, total: number): number {
  let end = total;
  while (end > 0 && !isPublished(daily, end - 1)) end--;
  return end;
}

/**
 * Map one location's daily block to `DayForecast[]`, dropping trailing days the
 * API has reserved a date for but not yet filled in.
 *
 * The trap: Open-Meteo publishes the final forecast day's `time` entry hours
 * before that day's values, so a 16-day request routinely returns 16 dates and
 * 15 days of data. Letting the defaults below cover the gap manufactures a
 * plausible-looking day - daylight 0, half cloud, no rain, 15 C - that scores,
 * renders as a real chip in the outlook, and skews the 16-day averages. A day
 * with no data must read as "no data", the same way AirQualityNote refuses to
 * report a null series as clean air.
 *
 * So the result may be shorter than `daily.time`, and it varies per location:
 * within one multi-location response some places publish all 16 days while
 * others publish 15. Consumers must look days up by date, never by index.
 */
export function mapDaily(daily: OpenMeteoDaily): DayForecast[] {
  const time = daily.time ?? [];
  const published = publishedLength(daily, time.length);
  const days: DayForecast[] = [];
  for (let i = 0; i < published; i++) {
    const daylight = daily.daylight_duration?.[i] ?? 0;
    const cloud = daily.cloud_cover_mean?.[i] ?? 50;
    // Some regions lack sunshine data; estimate it from cloud cover so they
    // still rank sensibly instead of scoring zero.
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

/**
 * Fetch daily forecasts for many coordinates, batched into multi-location
 * requests. Result order matches the input coordinate order. If some (but not
 * all) batches fail after retrying, their coordinates get empty forecasts so
 * index alignment survives and the rest of the results still render.
 */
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
  /** Forecast horizon, clamped to 1–MAX_FORECAST_DAYS. Defaults to FORECAST_DAYS. */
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

/**
 * Fetch the forecast for one place, with extras the batch/grid path skips: a
 * longer horizon (up to MAX_FORECAST_DAYS) and snow variables. Defaults to
 * `timezone=auto` (destination-local) — unlike fetchDailyForecasts, which pins
 * the requester's calendar — so the returned `timezone`/`utcOffsetSeconds` are
 * the place's own and components can show local time. Pass
 * `timezone: systemTimeZone()` when date alignment with the grid forecast
 * matters more than local dates.
 */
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
