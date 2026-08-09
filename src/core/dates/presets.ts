import { addIsoDays, TIME_WINDOWS, windowRange } from '../scoring/window';
import type { WindowId } from '../types';
import type { DateRange } from './range';
import { normalizeDateRange, sameDateRange } from './range';


export { windowRange };


export function resolveTravelRange(
  dateRange: DateRange | null | undefined,
  fallbackWindow: WindowId,
  now: Date = new Date(),
): DateRange {
  return normalizeDateRange(dateRange) ?? windowRange(fallbackWindow, now);
}


export function matchingWindow(range: DateRange, now: Date = new Date()): WindowId | null {
  const normalized = normalizeDateRange(range);
  if (!normalized) return null;
  const hit = TIME_WINDOWS.find((w) => sameDateRange(windowRange(w.id, now), normalized));
  return hit?.id ?? null;
}


export function stayWindow(range: DateRange): { checkIn: string; checkOut: string } {
  
  
  const checkOut = range.end > range.start ? range.end : addIsoDays(range.start, 1);
  return { checkIn: range.start, checkOut };
}
