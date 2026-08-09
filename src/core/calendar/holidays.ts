
const API_BASE = 'https://date.nager.at/api/v3';

export interface PublicHoliday {
  date: string;
  localName: string;
  name: string;
  global: boolean;
  counties: string[] | null;
  types: string[];
}

export interface LongWeekend {
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  dayCount: number;
  needBridgeDay: boolean;
}

interface RawHoliday {
  date?: string;
  localName?: string;
  name?: string;
  global?: boolean;
  counties?: string[] | null;
  types?: string[];
}

interface RawLongWeekend {
  startDate?: string;
  endDate?: string;
  dayCount?: number;
  needBridgeDay?: boolean;
}

export interface CalendarFetchOptions {
  fetchImpl?: typeof fetch;
}

async function fetchNager<T>(path: string, fetchImpl: typeof fetch): Promise<T[]> {
  const res = await fetchImpl(`${API_BASE}/${path}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Calendar request failed: HTTP ${res.status}`);
  const json = (await res.json()) as T[] | null;
  return Array.isArray(json) ? json : [];
}

export async function fetchPublicHolidays(
  countryCode: string,
  year: number,
  opts: CalendarFetchOptions = {},
): Promise<PublicHoliday[]> {
  const { fetchImpl = fetch } = opts;
  const raw = await fetchNager<RawHoliday>(`PublicHolidays/${year}/${countryCode}`, fetchImpl);
  return raw
    .filter((h): h is RawHoliday & { date: string } => typeof h.date === 'string')
    .map((h) => ({
      date: h.date,
      localName: h.localName ?? h.name ?? '',
      name: h.name ?? h.localName ?? '',
      global: h.global ?? true,
      counties: h.counties ?? null,
      types: h.types ?? [],
    }));
}

export async function fetchLongWeekends(
  countryCode: string,
  year: number,
  opts: CalendarFetchOptions = {},
): Promise<LongWeekend[]> {
  const { fetchImpl = fetch } = opts;
  const raw = await fetchNager<RawLongWeekend>(`LongWeekend/${year}/${countryCode}`, fetchImpl);
  return raw
    .filter(
      (w): w is RawLongWeekend & { startDate: string; endDate: string } =>
        typeof w.startDate === 'string' && typeof w.endDate === 'string',
    )
    .map((w) => ({
      startDate: w.startDate,
      endDate: w.endDate,
      dayCount: w.dayCount ?? 0,
      needBridgeDay: w.needBridgeDay ?? false,
    }));
}

export function holidaysOnDate(holidays: PublicHoliday[], isoDate: string): PublicHoliday[] {
  return holidays.filter((h) => h.date === isoDate);
}

export function holidaysInRange(
  holidays: PublicHoliday[],
  startIso: string,
  endIso: string,
): PublicHoliday[] {
  const [lo, hi] = startIso <= endIso ? [startIso, endIso] : [endIso, startIso];
  return holidays.filter((h) => h.date >= lo && h.date <= hi);
}

export function upcomingLongWeekends(
  weekends: LongWeekend[],
  fromIso: string,
  limit: number,
): LongWeekend[] {
  return weekends
    .filter((w) => w.endDate >= fromIso)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, Math.max(0, limit));
}

export function yearsToFetch(fromIso: string): number[] {
  const year = Number(fromIso.slice(0, 4));
  return Number.isFinite(year) ? [year, year + 1] : [new Date().getFullYear()];
}
