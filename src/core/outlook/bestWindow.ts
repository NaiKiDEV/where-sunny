import { type ComfortPrefs, DEFAULT_COMFORT, scoreDays } from '../scoring/score';
import type { DayForecast } from '../types';
import { type BestWindowResult, searchWindows, toDayNumber } from './windowSearch';

export type { BestWindowResult };

/** One candidate day for the sliding window; `score: null` = unscoreable. */
export interface BestWindowEntry {
  /** Calendar date, YYYY-MM-DD. */
  date: string;
  score: number | null;
}

export const DEFAULT_WINDOW_LENGTHS = [2, 3, 4, 5];

// A whole 16-day forecast judged on a handful of days is a recommendation made
// on thin data, so make none. Deliberately not applied by rankWindows: inside a
// user-chosen range those same few days can be full coverage, not thin data.
const MIN_SCOREABLE_DAYS = 5;

/**
 * The best stretch of consecutive days to travel, found by sliding windows of
 * the given lengths over the scoreable days - see searchWindows for the
 * selection rule, which this shares with the ranked-range path.
 *
 * Returns null when nothing is worth recommending: no window clears the average
 * floor, or fewer than 5 scoreable days overall.
 */
export function bestWindow(
  entries: BestWindowEntry[],
  lengths: number[] = DEFAULT_WINDOW_LENGTHS,
): BestWindowResult | null {
  const scoreable = entries
    .filter((entry) => entry.score !== null && Number.isFinite(entry.score))
    .map((entry) => ({ date: entry.date, score: entry.score!, dayNumber: toDayNumber(entry.date) }))
    .sort((a, b) => a.dayNumber - b.dayNumber);
  if (scoreable.length < MIN_SCOREABLE_DAYS) return null;

  return searchWindows(scoreable, lengths).best;
}

/**
 * Best window over raw forecast days, scored with the exact same model as the
 * day strip and outlook strip (scoreDays + the user's comfort profile).
 * Convenience for callers holding a PlaceForecast: the best-window chip, and
 * stay links defaulting check-in/check-out to the window's dates.
 */
export function bestForecastWindow(
  days: DayForecast[],
  prefs: ComfortPrefs = DEFAULT_COMFORT,
  lengths: number[] = DEFAULT_WINDOW_LENGTHS,
): BestWindowResult | null {
  const scored = scoreDays(days, prefs);
  return bestWindow(
    scored.map((day) => ({ date: day.date, score: day.score })),
    lengths,
  );
}
