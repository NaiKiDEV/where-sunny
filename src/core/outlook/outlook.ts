import { type ComfortPrefs, DEFAULT_COMFORT, scoreDays } from '../scoring/score';
import type { DayForecast, ScoredDay } from '../types';
import { FORECAST_DAYS } from '../weather/openMeteo';

export function outlookDays(
  days: DayForecast[],
  afterDate?: string,
  prefs: ComfortPrefs = DEFAULT_COMFORT,
): ScoredDay[] {
  const tail =
    afterDate === undefined
      ? days.slice(FORECAST_DAYS)
      : days.filter((day) => day.date > afterDate);
  return scoreDays(tail, prefs);
}
