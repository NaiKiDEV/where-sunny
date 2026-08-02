import { isBannedPlace } from '../bannedCountries';
import { HORIZON_DAYS, horizonStatus } from '../dates/horizon';
import type { DateRange } from '../dates/range';
import { normalizeDateRange } from '../dates/range';
import type { Place } from '../types';

/**
 * Cap on watched spans. Matches MAX_PINS: both are deliberate, user-curated
 * collections of places, unlike the auto-filled recents ring
 * (MAX_RECENT_PLACES = 8). Past entries are pruned before the cap is tested, so
 * a full list unblocks itself as trips go by rather than wedging the user.
 */
export const MAX_WATCHLIST = 12;

/**
 * "Watching Faro for 10-24 Aug." Purely local: on a later visit, once that span
 * has entered the forecast horizon, the app can surface it unprompted. No
 * server, no push.
 */
export interface WatchEntry {
  /** Deterministic `placeKey|start|end`; doubles as the dedupe key. */
  id: string;
  /**
   * Denormalized snapshot rather than a key. Bundled-city keys are index-based
   * and drift across dataset rebuilds, so a key alone would not survive one - a
   * saved entry has to carry enough to render and forecast itself. Same
   * reasoning as TripStop.place; see core/trip/trip.ts.
   */
  place: Place;
  range: DateRange;
  /** ISO timestamp of when the user started watching. */
  createdAt: string;
}

export function watchEntryId(placeKey: string, range: DateRange): string {
  return `${placeKey}|${range.start}|${range.end}`;
}

/** Build an entry, or null when the span is not a usable date range. */
export function createWatchEntry(
  place: Place,
  range: DateRange,
  createdAt: string,
): WatchEntry | null {
  const normalized = normalizeDateRange(range);
  if (!normalized) return null;
  return { id: watchEntryId(place.key, normalized), place, range: normalized, createdAt };
}

/** Structural guard for an entry off untrusted storage. */
export function isWatchEntry(value: unknown): value is WatchEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Partial<WatchEntry>;
  if (typeof entry.id !== 'string' || typeof entry.createdAt !== 'string') return false;
  if (typeof entry.place !== 'object' || entry.place === null) return false;
  if (typeof entry.place.key !== 'string') return false;
  return normalizeDateRange(entry.range) !== null;
}

/**
 * True once the watched span reaches into the forecast horizon - the moment the
 * app has something real to say about it.
 */
export function hasEnteredHorizon(
  entry: WatchEntry,
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): boolean {
  const status = horizonStatus(entry.range, todayIso, horizonDays);
  return status === 'within' || status === 'partial';
}

/** True once the span is entirely behind us and the entry is dead weight. */
export function isPastWatch(entry: WatchEntry, todayIso: string): boolean {
  return entry.range.end < todayIso;
}

/** Chronological by start date, then by place name for a stable tie-break. */
export function sortWatchlist(entries: readonly WatchEntry[]): WatchEntry[] {
  return [...entries].sort(
    (a, b) =>
      a.range.start.localeCompare(b.range.start) || a.place.name.localeCompare(b.place.name),
  );
}

/**
 * Add an entry, deduping on place+span. Past entries are dropped first so the
 * cap reflects live plans; the result stays chronological.
 *
 * Returns null - not a copy - when the entry is a duplicate or the list is
 * genuinely full, so callers can leave state untouched rather than churn a new
 * array identity. Declining silently at the cap mirrors addPin at MAX_PINS.
 */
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

/** Drop spans that have finished. Order of the survivors is preserved. */
export function prunePastWatches(entries: readonly WatchEntry[], todayIso: string): WatchEntry[] {
  return entries.filter((e) => !isPastWatch(e, todayIso));
}

/** The entries worth surfacing right now: forecastable, in chronological order. */
export function watchesInHorizon(
  entries: readonly WatchEntry[],
  todayIso: string,
  horizonDays: number = HORIZON_DAYS,
): WatchEntry[] {
  return sortWatchlist(entries.filter((e) => hasEnteredHorizon(e, todayIso, horizonDays)));
}

/**
 * Rehydration scrub. Drops anything malformed and anything in a banned country,
 * mirroring what the store's merge() already does for pins and trip stops -
 * otherwise a banned place would survive here after being purged everywhere
 * else. Tolerates a missing or non-array value, since an older saved blob
 * simply has no watchlist key.
 */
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
