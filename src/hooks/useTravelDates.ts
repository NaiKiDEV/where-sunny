import { useMemo } from 'react';
import { horizonDates } from '../core/dates/horizon';
import { resolveTravelRange } from '../core/dates/presets';
import type { DateRange } from '../core/dates/range';
import type { WindowId } from '../core/types';
import { forecastDaysForRange } from '../core/weather/openMeteo';
import { useAppStore } from '../state/store';
import { useLocalDate } from './useLocalDate';

export interface TravelDates {
  range: DateRange;
  dates: string[];
  forecastDays: number;
}

export function useTravelDates(fallbackWindow: WindowId): TravelDates {
  const dateRange = useAppStore((s) => s.dateRange);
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
