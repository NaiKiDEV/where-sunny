import { addIsoDays, windowRange } from '../scoring/window';
import type { WindowId } from '../types';
import type { DateRange } from './range';
import { normalizeDateRange } from './range';

export { windowRange };

export function resolveTravelRange(
  dateRange: DateRange | null | undefined,
  fallbackWindow: WindowId,
  now: Date = new Date(),
): DateRange {
  return normalizeDateRange(dateRange) ?? windowRange(fallbackWindow, now);
}

export function stayWindow(range: DateRange): { checkIn: string; checkOut: string } {
  const checkOut = range.end > range.start ? range.end : addIsoDays(range.start, 1);
  return { checkIn: range.start, checkOut };
}
