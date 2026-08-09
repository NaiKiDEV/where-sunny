
import type { LatLon } from '../types';

const MARINE_BASE = 'https://marine-api.open-meteo.com/v1/marine';
const MARINE_FORECAST_DAYS = 7;

const MAX_COASTAL_ELEVATION_M = 50;

const SWIM_FRESH_MIN_C = 18;
const SWIM_PLEASANT_MIN_C = 21;
const SWIM_WARM_ABOVE_C = 24;

const WAVE_CALM_BELOW_M = 0.5;
const WAVE_ROUGH_ABOVE_M = 1.25;

export interface MarineDay {
  date: string; // YYYY-MM-DD
  seaTempMax: number | null; // °C, null where the model has no sea
  waveHeightMax: number | null; // metres, significant wave height
}

export interface SeaLevelHour {
  time: string; // destination-local ISO minute time, e.g. '2026-07-16T14:00'
  height: number | null; // metres relative to mean sea level, null inland
}


export interface MarineDaySeries extends Array<MarineDay> {
  seaLevels?: SeaLevelHour[];
}


export type SwimBand = 'cold' | 'fresh' | 'pleasant' | 'warm';


export type WaveComfort = 'calm' | 'moderate' | 'rough';

export interface FetchMarineOptions {
  fetchImpl?: typeof fetch;
  days?: number;
  timezone?: string;
  
  includeSeaLevel?: boolean;
}

export function swimBand(seaTempC: number): SwimBand {
  if (seaTempC < SWIM_FRESH_MIN_C) return 'cold';
  if (seaTempC < SWIM_PLEASANT_MIN_C) return 'fresh';
  if (seaTempC <= SWIM_WARM_ABOVE_C) return 'pleasant';
  return 'warm';
}

export function waveComfort(waveHeightM: number): WaveComfort {
  if (waveHeightM < WAVE_CALM_BELOW_M) return 'calm';
  if (waveHeightM <= WAVE_ROUGH_ABOVE_M) return 'moderate';
  return 'rough';
}


export function isLikelyCoastal(place: { elevation?: number }): boolean {
  return place.elevation === undefined || place.elevation <= MAX_COASTAL_ELEVATION_M;
}

export function buildMarineDailyUrl(
  coord: LatLon,
  days = MARINE_FORECAST_DAYS,
  timezone = 'auto',
  includeSeaLevel = false,
): string {
  const params = new URLSearchParams({
    latitude: coord.lat.toFixed(3),
    longitude: coord.lon.toFixed(3),
    daily: 'sea_surface_temperature_max,wave_height_max',
    forecast_days: String(days),
    timezone,
  });
  if (includeSeaLevel) params.set('hourly', 'sea_level_height_msl');
  return `${MARINE_BASE}?${params}`;
}

interface MarineDailyJson {
  daily?: {
    time?: (string | null)[];
    sea_surface_temperature_max?: (number | null)[];
    wave_height_max?: (number | null)[];
  };
  hourly?: {
    time?: (string | null)[];
    sea_level_height_msl?: (number | null)[];
  };
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function parseMarineDaily(json: unknown): MarineDay[] {
  const daily = (json as MarineDailyJson).daily ?? {};
  return (daily.time ?? [])
    .map((date, i) => ({
      date: date ?? '',
      seaTempMax: finiteOrNull(daily.sea_surface_temperature_max?.[i]),
      waveHeightMax: finiteOrNull(daily.wave_height_max?.[i]),
    }))
    .filter((day) => day.date !== '');
}


export function parseSeaLevelHours(json: unknown): SeaLevelHour[] {
  const hourly = (json as MarineDailyJson).hourly ?? {};
  return (hourly.time ?? [])
    .map((time, i) => ({
      time: time ?? '',
      height: finiteOrNull(hourly.sea_level_height_msl?.[i]),
    }))
    .filter((hour) => hour.time !== '');
}


export async function fetchMarineDaily(
  coord: LatLon,
  options: FetchMarineOptions = {},
): Promise<MarineDaySeries | null> {
  const {
    fetchImpl = fetch,
    days = MARINE_FORECAST_DAYS,
    timezone = 'auto',
    includeSeaLevel = false,
  } = options;
  const res = await fetchImpl(buildMarineDailyUrl(coord, days, timezone, includeSeaLevel));
  if (!res.ok) return null;
  const json = await res.json();
  const parsed: MarineDaySeries = parseMarineDaily(json);
  if (!parsed.some((day) => day.seaTempMax !== null)) return null;
  if (includeSeaLevel) parsed.seaLevels = parseSeaLevelHours(json);
  return parsed;
}


export function buildMarineUrl(coords: LatLon[]): string {
  const params = new URLSearchParams({
    latitude: coords.map((c) => c.lat.toFixed(3)).join(','),
    longitude: coords.map((c) => c.lon.toFixed(3)).join(','),
    current: 'sea_surface_temperature',
  });
  return `${MARINE_BASE}?${params}`;
}

export function parseSeaTemp(json: unknown): number | null {
  const value = (json as { current?: { sea_surface_temperature?: number | null } }).current
    ?.sea_surface_temperature;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}


export function parseSeaTemps(json: unknown, count: number): (number | null)[] {
  const locations = (Array.isArray(json) ? json : [json]) as unknown[];
  return Array.from({ length: count }, (_, i) => parseSeaTemp(locations[i]));
}


export type SeaTempProbe = LatLon & { elevation?: number };

async function probeTogether(
  coords: LatLon[],
  fetchImpl: typeof fetch,
): Promise<(number | null)[] | null> {
  try {
    const res = await fetchImpl(buildMarineUrl(coords));
    return res.ok ? parseSeaTemps(await res.json(), coords.length) : null;
  } catch {
    return null;
  }
}

async function probeSeparately(
  coords: LatLon[],
  fetchImpl: typeof fetch,
): Promise<(number | null)[]> {
  const settled = await Promise.allSettled(
    coords.map(async (coord) => {
      const res = await fetchImpl(buildMarineUrl([coord]));
      return res.ok ? parseSeaTemp(await res.json()) : null;
    }),
  );
  return settled.map((r) => (r.status === 'fulfilled' ? r.value : null));
}


export async function fetchSeaTemps(
  coords: SeaTempProbe[],
  options: { fetchImpl?: typeof fetch } = {},
): Promise<(number | null)[]> {
  const { fetchImpl = fetch } = options;
  const temps: (number | null)[] = coords.map(() => null);

  const eligible = coords.flatMap((coord, index) =>
    isLikelyCoastal(coord) ? [{ coord, index }] : [],
  );
  if (eligible.length === 0) return temps;

  const probed = eligible.map((e) => e.coord);
  const readings =
    (await probeTogether(probed, fetchImpl)) ?? (await probeSeparately(probed, fetchImpl));
  eligible.forEach(({ index }, i) => {
    temps[index] = readings[i] ?? null;
  });
  return temps;
}
