import { addIsoDays, toLocalIsoDate } from '../scoring/window';
import { MAX_FORECAST_DAYS } from '../weather/openMeteo';
import type { DateRange } from './range';
import { intersectRanges, rangeDates } from './range';

/**
 * How far ahead a forecast can reach at all. Sourced from the weather module so
 * there is one horizon in the codebase, not two that drift.
 */
export const HORIZON_DAYS = MAX_FORECAST_DAYS;

/**
 * Where a travel span sits relative to the forecast horizon.
 * - `past`: entirely behind us, nothing to show.
 * - `within`: fully forecastable.
 * - `partial`: overlaps the horizon but runs off one end.
 * - `beyond`: still too far out; only climate normals can speak to it.
 */
export type HorizonStatus = 'past' | 'within' | 'partial' | 'beyond';

/** The forecastable span: today through today + `horizonDays` - 1, inclusive. */
export function forecastHorizon(
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): DateRange {
  const days = Math.max(1, Math.floor(horizonDays));
  return { start: todayIso, end: addIsoDays(todayIso, days - 1) };
}

/** Today as a local ISO date - the anchor every horizon helper is measured from. */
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

/**
 * The part of `range` a forecast can actually cover, or null when none of it
 * can. A span that began yesterday clamps forward to today; one that runs past
 * the horizon clamps back to the last forecastable day.
 */
export function clampToHorizon(
  range: DateRange,
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): DateRange | null {
  return intersectRanges(range, forecastHorizon(todayIso, horizonDays));
}

/**
 * ISO dates to score a place on for this travel span. Empty when the span is
 * past or still beyond the horizon, which callers should read as "no forecast
 * to show" rather than "no good weather".
 */
export function horizonDates(
  range: DateRange,
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): string[] {
  const clamped = clampToHorizon(range, todayIso, horizonDays);
  return clamped ? rangeDates(clamped, Math.max(1, Math.floor(horizonDays))) : [];
}
