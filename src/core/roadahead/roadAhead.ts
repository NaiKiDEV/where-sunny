import type { AheadHour } from '../weather/hourly';

export type RoadFlagKind = 'ice' | 'snow' | 'rain' | 'fog' | 'gusty';

export interface RoadFlag {
  kind: RoadFlagKind;
  distanceKm: number;
}

export interface RoadSample {
  distanceKm: number;
  hour: AheadHour | null;
}

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const FOG_CODES = new Set([45, 48]);

const ICE_TEMP_C = 2;
const ICE_PRECIP_PROB = 50;
const SNOW_TEMP_C = 1;
const RAIN_PRECIP_MM = 0.2;
const RAIN_PRECIP_PROB = 50;
const FOG_VISIBILITY_M = 2000;
const GUST_KMH = 50;
const MAX_FLAGS = 2;

const FLAG_PRIORITY: RoadFlagKind[] = ['ice', 'snow', 'rain', 'fog', 'gusty'];

function isFiring(kind: RoadFlagKind, hour: AheadHour): boolean {
  switch (kind) {
    case 'ice':
      return hour.temp <= ICE_TEMP_C && hour.precipProb >= ICE_PRECIP_PROB;
    case 'snow':
      return SNOW_CODES.has(hour.weatherCode) || (hour.precipMm > 0 && hour.temp <= SNOW_TEMP_C);
    case 'rain':
      return (
        RAIN_CODES.has(hour.weatherCode) ||
        (hour.precipMm >= RAIN_PRECIP_MM && hour.precipProb >= RAIN_PRECIP_PROB)
      );
    case 'fog':
      return FOG_CODES.has(hour.weatherCode) || hour.visibilityM <= FOG_VISIBILITY_M;
    case 'gusty':
      return hour.gustKmh >= GUST_KMH;
  }
}

export function roadAheadFlags(samples: RoadSample[]): RoadFlag[] {
  const nearest = new Map<RoadFlagKind, number>();
  for (const sample of samples) {
    if (!sample.hour) continue;
    for (const kind of FLAG_PRIORITY) {
      if (!isFiring(kind, sample.hour)) continue;
      const prev = nearest.get(kind);
      if (prev === undefined || sample.distanceKm < prev) nearest.set(kind, sample.distanceKm);
    }
  }
  const flags: RoadFlag[] = [];
  for (const kind of FLAG_PRIORITY) {
    const distanceKm = nearest.get(kind);
    if (distanceKm !== undefined) flags.push({ kind, distanceKm });
  }
  return flags.slice(0, MAX_FLAGS);
}
