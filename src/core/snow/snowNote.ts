import type { DayForecast, Place } from '../types';

export const FRESH_SNOW_MIN_CM = 5;
export const BASE_DEPTH_MIN_CM = 20;

export type SnowPlace = Pick<Place, 'lat' | 'elevation'>;

export interface FreshSnow {
  day: string;
  totalCm: number;
}

export interface SnowNote {
  freshSnow?: FreshSnow;
  baseDepthCm?: number;
  show: boolean;
}

export function isSnowSeason(isoDate: string, lat: number): boolean {
  const month = Number(isoDate.slice(5, 7));
  if (!Number.isFinite(month) || month < 1 || month > 12) return false;
  return lat >= 0 ? month >= 10 || month <= 4 : month >= 4 && month <= 10;
}

export function snowNote(days: DayForecast[], place: SnowPlace, date: string): SnowNote | null {
  const withData = days.filter(
    (d) => d.snowfallSum !== undefined || d.snowDepthMax !== undefined,
  );
  if (withData.length === 0) return null;

  let totalCm = 0;
  let snowiestDay: string | undefined;
  let snowiestCm = 0;
  let maxDepthM = 0;
  for (const day of withData) {
    const fall = day.snowfallSum ?? 0;
    totalCm += fall;
    if (fall > snowiestCm) {
      snowiestCm = fall;
      snowiestDay = day.date;
    }
    maxDepthM = Math.max(maxDepthM, day.snowDepthMax ?? 0);
  }

  const freshSnow: FreshSnow | undefined =
    totalCm >= FRESH_SNOW_MIN_CM && snowiestDay !== undefined
      ? { day: snowiestDay, totalCm: Math.round(totalCm) }
      : undefined;

  const depthCm = Math.round(maxDepthM * 100);
  const baseDepthCm =
    depthCm >= BASE_DEPTH_MIN_CM && isSnowSeason(date, place.lat) ? depthCm : undefined;

  return { freshSnow, baseDepthCm, show: freshSnow !== undefined || baseDepthCm !== undefined };
}
