import { addIsoDays } from '../scoring/window';

/**
 * An inclusive travel span in local ISO dates (`YYYY-MM-DD`).
 *
 * The app deliberately keeps dates as ISO strings rather than pulling in a date
 * library: that form sorts and compares lexicographically, which is all the
 * range algebra below needs. Build one through {@link makeDateRange} or
 * {@link normalizeDateRange} so `end >= start` always holds.
 */
export interface DateRange {
  /** ISO `YYYY-MM-DD`, inclusive. */
  start: string;
  /** ISO `YYYY-MM-DD`, inclusive; never earlier than `start`. */
  end: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const MS_PER_DAY = 86_400_000;

/**
 * Upper bound on how many dates {@link rangeDates} will materialise. A getaway
 * is never a year long, so this only ever fires on a corrupt range - it stops
 * one from allocating unboundedly.
 */
export const MAX_RANGE_DAYS = 366;

/** True for a real calendar date in `YYYY-MM-DD` form (rejects `2026-02-30`). */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  // Round-trip through the calendar: Date rolls 2026-02-30 forward to March, so
  // comparing the parts back is what actually rejects impossible days.
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/**
 * Coerce untrusted input into a valid range, swapping a reversed start/end.
 * Returns null when either side is not a real ISO date. Used for user input and
 * for persisted blobs alike, so a corrupt saved range degrades to "unset".
 */
export function normalizeDateRange(value: unknown): DateRange | null {
  if (typeof value !== 'object' || value === null) return null;
  const { start, end } = value as { start?: unknown; end?: unknown };
  if (!isIsoDate(start) || !isIsoDate(end)) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}

/** Build a range from two ISO dates, swapping them when the user picked backwards. */
export function makeDateRange(start: string, end: string): DateRange | null {
  return normalizeDateRange({ start, end });
}

function utcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  // UTC, not local: a DST boundary inside the span would otherwise make a day
  // 23 or 25 hours long and skew the division.
  return Date.UTC(y, m - 1, d);
}

/** Inclusive length in days; a single-day range is 1. */
export function rangeLengthDays(range: DateRange): number {
  return Math.round((utcMs(range.end) - utcMs(range.start)) / MS_PER_DAY) + 1;
}

/** Every date in the range, inclusive and ascending, capped at `maxDays`. */
export function rangeDates(range: DateRange, maxDays: number = MAX_RANGE_DAYS): string[] {
  const count = Math.min(rangeLengthDays(range), Math.max(0, Math.floor(maxDays)));
  return Array.from({ length: count }, (_, i) => addIsoDays(range.start, i));
}

/** True when `isoDate` falls inside the range (both ends inclusive). */
export function isDateInRange(isoDate: string, range: DateRange): boolean {
  return isoDate >= range.start && isoDate <= range.end;
}

/** True when the two ranges share at least one day. */
export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  return a.start <= b.end && b.start <= a.end;
}

/** The days both ranges cover, or null when they do not touch. */
export function intersectRanges(a: DateRange, b: DateRange): DateRange | null {
  if (!rangesOverlap(a, b)) return null;
  return {
    start: a.start > b.start ? a.start : b.start,
    end: a.end < b.end ? a.end : b.end,
  };
}

/** Whole days from `fromIsoDate` to the range's start; negative once it has begun. */
export function daysUntilRangeStart(range: DateRange, fromIsoDate: string): number {
  return Math.round((utcMs(range.start) - utcMs(fromIsoDate)) / MS_PER_DAY);
}

/** True when both ends match - the two ranges describe the same span. */
export function sameDateRange(a: DateRange | null, b: DateRange | null): boolean {
  if (a === null || b === null) return a === b;
  return a.start === b.start && a.end === b.end;
}
