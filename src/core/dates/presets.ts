import { addIsoDays, TIME_WINDOWS, windowRange } from '../scoring/window';
import type { WindowId } from '../types';
import type { DateRange } from './range';
import { normalizeDateRange, sameDateRange } from './range';

/** Preset-to-range conversion, re-exported so `core/dates` is the one place a
 *  consumer needs to reach for when it thinks in ranges. */
export { windowRange };

/**
 * The effective travel span. An explicit range always wins; the preset is the
 * fallback for users who never picked dates. Every consumer should resolve
 * through here so there is exactly one answer to "when is the user going".
 */
export function resolveTravelRange(
  dateRange: DateRange | null | undefined,
  fallbackWindow: WindowId,
  now: Date = new Date(),
): DateRange {
  return normalizeDateRange(dateRange) ?? windowRange(fallbackWindow, now);
}

/**
 * The preset whose span equals `range` right now, or null for a custom one.
 * Lets the preset chips light up without storing a second source of truth -
 * and correctly stops matching once "this weekend" has moved on.
 */
export function matchingWindow(range: DateRange, now: Date = new Date()): WindowId | null {
  const normalized = normalizeDateRange(range);
  if (!normalized) return null;
  const hit = TIME_WINDOWS.find((w) => sameDateRange(windowRange(w.id, now), normalized));
  return hit?.id ?? null;
}

/** Nights implied by a span, for lodging links: a single day still books one night. */
export function stayWindow(range: DateRange): { checkIn: string; checkOut: string } {
  // Providers reject a zero-night stay, so a same-day range checks out the next
  // morning rather than on its own start date. See core/lodging/stayLinks.
  const checkOut = range.end > range.start ? range.end : addIsoDays(range.start, 1);
  return { checkIn: range.start, checkOut };
}
