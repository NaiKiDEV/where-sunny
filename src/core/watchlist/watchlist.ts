import { isBannedPlace } from '../bannedCountries';
import { HORIZON_DAYS, horizonStatus } from '../dates/horizon';
import type { DateRange } from '../dates/range';
import { normalizeDateRange } from '../dates/range';
import type { Place } from '../types';


export const MAX_WATCHLIST = 12;


export interface WatchEntry {
  
  id: string;
  
  place: Place;
  range: DateRange;
  
  createdAt: string;
}

export function watchEntryId(placeKey: string, range: DateRange): string {
  return `${placeKey}|${range.start}|${range.end}`;
}


export function createWatchEntry(
  place: Place,
  range: DateRange,
  createdAt: string,
): WatchEntry | null {
  const normalized = normalizeDateRange(range);
  if (!normalized) return null;
  return { id: watchEntryId(place.key, normalized), place, range: normalized, createdAt };
}


export function isWatchEntry(value: unknown): value is WatchEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Partial<WatchEntry>;
  if (typeof entry.id !== 'string' || typeof entry.createdAt !== 'string') return false;
  if (typeof entry.place !== 'object' || entry.place === null) return false;
  if (typeof entry.place.key !== 'string') return false;
  return normalizeDateRange(entry.range) !== null;
}


export function hasEnteredHorizon(
  entry: WatchEntry,
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): boolean {
  const status = horizonStatus(entry.range, todayIso, horizonDays);
  return status === 'within' || status === 'partial';
}


export function isPastWatch(entry: WatchEntry, todayIso: string): boolean {
  return entry.range.end < todayIso;
}


export function sortWatchlist(entries: readonly WatchEntry[]): WatchEntry[] {
  return [...entries].sort(
    (a, b) =>
      a.range.start.localeCompare(b.range.start) || a.place.name.localeCompare(b.place.name),
  );
}


export function addToWatchlist(
  entries: readonly WatchEntry[],
  entry: WatchEntry,
  todayIso: string,
  cap: number = MAX_WATCHLIST,
): WatchEntry[] | null {
  const live = prunePastWatches(entries, todayIso);
  if (live.some((e) => e.id === entry.id)) return null;
  if (live.length >= cap) return null;
  return sortWatchlist([...live, entry]);
}

export function removeFromWatchlist(entries: readonly WatchEntry[], id: string): WatchEntry[] {
  return entries.filter((e) => e.id !== id);
}


export function prunePastWatches(entries: readonly WatchEntry[], todayIso: string): WatchEntry[] {
  return entries.filter((e) => !isPastWatch(e, todayIso));
}


export function watchesInHorizon(
  entries: readonly WatchEntry[],
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): WatchEntry[] {
  return sortWatchlist(entries.filter((e) => hasEnteredHorizon(e, todayIso, horizonDays)));
}


export function sanitizeWatchlist(value: unknown): WatchEntry[] {
  if (!Array.isArray(value)) return [];
  const clean: WatchEntry[] = [];
  for (const raw of value) {
    if (!isWatchEntry(raw)) continue;
    if (isBannedPlace(raw.place)) continue;
    const range = normalizeDateRange(raw.range);
    if (!range) continue;
    clean.push({ ...raw, range });
  }
  return clean;
}
