import { addIsoDays } from '../scoring/window';


export interface DateRange {
  
  start: string;
  
  end: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const MS_PER_DAY = 86_400_000;


export const MAX_RANGE_DAYS = 366;


export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  
  
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}


export function normalizeDateRange(value: unknown): DateRange | null {
  if (typeof value !== 'object' || value === null) return null;
  const { start, end } = value as { start?: unknown; end?: unknown };
  if (!isIsoDate(start) || !isIsoDate(end)) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}


export function makeDateRange(start: string, end: string): DateRange | null {
  return normalizeDateRange({ start, end });
}

function utcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  
  
  return Date.UTC(y, m - 1, d);
}


export function rangeLengthDays(range: DateRange): number {
  return Math.round((utcMs(range.end) - utcMs(range.start)) / MS_PER_DAY) + 1;
}


export function rangeDates(range: DateRange, maxDays: number = MAX_RANGE_DAYS): string[] {
  const count = Math.min(rangeLengthDays(range), Math.max(0, Math.floor(maxDays)));
  return Array.from({ length: count }, (_, i) => addIsoDays(range.start, i));
}


export function isDateInRange(isoDate: string, range: DateRange): boolean {
  return isoDate >= range.start && isoDate <= range.end;
}


export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  return a.start <= b.end && b.start <= a.end;
}


export function intersectRanges(a: DateRange, b: DateRange): DateRange | null {
  if (!rangesOverlap(a, b)) return null;
  return {
    start: a.start > b.start ? a.start : b.start,
    end: a.end < b.end ? a.end : b.end,
  };
}


export function daysUntilRangeStart(range: DateRange, fromIsoDate: string): number {
  return Math.round((utcMs(range.start) - utcMs(fromIsoDate)) / MS_PER_DAY);
}


export function sameDateRange(a: DateRange | null, b: DateRange | null): boolean {
  if (a === null || b === null) return a === b;
  return a.start === b.start && a.end === b.end;
}
