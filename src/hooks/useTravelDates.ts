import { useMemo } from 'react';
import { horizonDates } from '../core/dates/horizon';
import { resolveTravelRange } from '../core/dates/presets';
import type { DateRange } from '../core/dates/range';
import type { WindowId } from '../core/types';
import { forecastDaysForRange } from '../core/weather/openMeteo';
import { useAppStore } from '../state/store';
import { useLocalDate } from './useLocalDate';

export interface TravelDates {
  /** The effective travel span: the user's picked range, or the preset fallback. */
  range: DateRange;
  /** The forecastable dates inside that span - what every scorer is fed. */
  dates: string[];
  /**
   * Forecast days to request so `dates` is actually covered. Must go in the
   * query key of whatever fetch it drives, or a widened range gets served the
   * previous, shorter cached response.
   */
  forecastDays: number;
}

/**
 * The one place a data hook turns "when is the user going" into the dates it
 * scores and the horizon it has to fetch. `fallbackWindow` is the legacy preset
 * used when no explicit range is set, so users who never pick dates see exactly
 * the behaviour they had before ranges existed.
 */
export function useTravelDates(fallbackWindow: WindowId): TravelDates {
  const dateRange = useAppStore((s) => s.dateRange);
  // todayIso keys the memo so spans roll over at local midnight and after the
  // device wakes from sleep, instead of freezing at yesterday's dates.
  const todayIso = useLocalDate();

  return useMemo(() => {
    const range = resolveTravelRange(dateRange, fallbackWindow);
    return {
      range,
      dates: horizonDates(range, todayIso),
      forecastDays: forecastDaysForRange(range, todayIso),
    };
  }, [dateRange, fallbackWindow, todayIso]);
}
