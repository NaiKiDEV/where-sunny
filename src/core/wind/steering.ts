import type { LatLon } from '../types';

const API_BASE = 'https://api.open-meteo.com/v1/forecast';
const MAX_ATTEMPTS = 2;

export const MIN_ARROW_ZOOM = 6;

export const ARROW_GRID_COLS = 6;
export const ARROW_GRID_ROWS = 4;

export interface GridBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface WindArrow {
  lon: number;
  lat: number;
  bearing: number;
  speedKmh: number;
}

export function gridPoints(
  bounds: GridBounds,
  cols = ARROW_GRID_COLS,
  rows = ARROW_GRID_ROWS,
): LatLon[] {
  const lonSpan = bounds.east - bounds.west;
  const latSpan = bounds.north - bounds.south;
  const points: LatLon[] = [];
  for (let j = 0; j < rows; j++) {
    const lat = bounds.south + ((j + 0.5) / rows) * latSpan;
    for (let i = 0; i < cols; i++) {
      const lon = bounds.west + ((i + 0.5) / cols) * lonSpan;
      points.push({ lat, lon });
    }
  }
  return points;
}

export function buildSteeringWindUrl(coords: LatLon[]): string {
  const params = new URLSearchParams({
    latitude: coords.map((c) => c.lat.toFixed(3)).join(','),
    longitude: coords.map((c) => c.lon.toFixed(3)).join(','),
    hourly: 'wind_speed_700hPa,wind_direction_700hPa,wind_speed_10m,wind_direction_10m',
    forecast_days: '1',
    timezone: 'GMT',
  });
  return `${API_BASE}?${params}`;
}

export function pickHourIndex(times: string[], nowUtcMs: number): number {
  let best = 0;
  let bestDelta = Infinity;
  for (let i = 0; i < times.length; i++) {
    const t = Date.parse(`${times[i]}Z`);
    if (Number.isNaN(t)) continue;
    const delta = Math.abs(t - nowUtcMs);
    if (delta < bestDelta) {
      bestDelta = delta;
      best = i;
    }
  }
  return best;
}

export function movementBearing(windFromDeg: number): number {
  return ((windFromDeg + 180) % 360 + 360) % 360;
}

interface SteeringHourly {
  time?: string[];
  wind_speed_700hPa?: (number | null)[];
  wind_direction_700hPa?: (number | null)[];
  wind_speed_10m?: (number | null)[];
  wind_direction_10m?: (number | null)[];
}

interface SteeringLocation {
  hourly?: SteeringHourly;
}

function numAt(list: (number | null)[] | undefined, i: number): number | undefined {
  const v = list?.[i];
  return typeof v === 'number' ? v : undefined;
}

export function parseSteeringResponse(
  json: unknown,
  coords: LatLon[],
  nowUtcMs: number,
): WindArrow[] {
  const locations = (Array.isArray(json) ? json : [json]) as SteeringLocation[];
  const arrows: WindArrow[] = [];
  for (let i = 0; i < coords.length; i++) {
    const hourly = locations[i]?.hourly;
    if (!hourly?.time) continue;
    const idx = pickHourIndex(hourly.time, nowUtcMs);
    const dir = numAt(hourly.wind_direction_700hPa, idx) ?? numAt(hourly.wind_direction_10m, idx);
    const speed = numAt(hourly.wind_speed_700hPa, idx) ?? numAt(hourly.wind_speed_10m, idx);
    if (dir === undefined || speed === undefined) continue;
    arrows.push({
      lon: coords[i].lon,
      lat: coords[i].lat,
      bearing: movementBearing(dir),
      speedKmh: speed,
    });
  }
  return arrows;
}

export interface FetchSteeringOptions {
  fetchImpl?: typeof fetch;
  nowMs?: number;
}

export async function fetchSteeringWind(
  coords: LatLon[],
  options: FetchSteeringOptions = {},
  attempt = 1,
): Promise<WindArrow[]> {
  const { fetchImpl = fetch, nowMs = Date.now() } = options;
  if (coords.length === 0) return [];
  try {
    const res = await fetchImpl(buildSteeringWindUrl(coords));
    if (!res.ok) throw new Error(`Open-Meteo wind request failed: HTTP ${res.status}`);
    return parseSteeringResponse(await res.json(), coords, nowMs);
  } catch (err) {
    if (attempt < MAX_ATTEMPTS) return fetchSteeringWind(coords, options, attempt + 1);
    throw err instanceof Error ? err : new Error(String(err));
  }
}
