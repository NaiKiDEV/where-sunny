import { type ComfortPrefs, DEFAULT_COMFORT, scoreDays } from '../scoring/score';
import type { DayForecast } from '../types';
import { type BestWindowResult, searchWindows, toScoreableDays } from './windowSearch';

export type { BestWindowResult };

export interface BestWindowEntry {
  date: string;
  score: number | null;
}

export const DEFAULT_WINDOW_LENGTHS = [2, 3, 4, 5];

const MIN_SCOREABLE_DAYS = 5;

export function bestWindow(
  entries: BestWindowEntry[],
  lengths: number[] = DEFAULT_WINDOW_LENGTHS,
): BestWindowResult | null {
  const scoreable = toScoreableDays(entries);
  if (scoreable.length < MIN_SCOREABLE_DAYS) return null;

  return searchWindows(scoreable, lengths).best;
}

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
