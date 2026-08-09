import { addIsoDays, toLocalIsoDate } from '../scoring/window';
import { MAX_FORECAST_DAYS } from '../weather/openMeteo';
import type { DateRange } from './range';
import { intersectRanges, rangeDates } from './range';


export const HORIZON_DAYS = MAX_FORECAST_DAYS;


export type HorizonStatus = 'past' | 'within' | 'partial' | 'beyond';


export function forecastHorizon(
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): DateRange {
  const days = Math.max(1, Math.floor(horizonDays));
  return { start: todayIso, end: addIsoDays(todayIso, days - 1) };
}


export function todayIsoDate(now: Date = new Date()): string {
  return toLocalIsoDate(now);
}

export function horizonStatus(
  range: DateRange,
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): HorizonStatus {
  const horizon = forecastHorizon(todayIso, horizonDays);
  if (range.end < horizon.start) return 'past';
  if (range.start > horizon.end) return 'beyond';
  const fullyInside = range.start >= horizon.start && range.end <= horizon.end;
  return fullyInside ? 'within' : 'partial';
}


export function clampToHorizon(
  range: DateRange,
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): DateRange | null {
  return intersectRanges(range, forecastHorizon(todayIso, horizonDays));
}


export function horizonDates(
  range: DateRange,
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): string[] {
  const clamped = clampToHorizon(range, todayIso, horizonDays);
  return clamped ? rangeDates(clamped, Math.max(1, Math.floor(horizonDays))) : [];
}
