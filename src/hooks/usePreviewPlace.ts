import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { haversineKm } from '../core/geo';
import { scorePlace } from '../core/scoring/rank';
import type { ScoredPlace } from '../core/types';
import { fetchDailyForecasts } from '../core/weather/openMeteo';
import { useAppStore } from '../state/store';
import { forecastQueryKey } from './forecastKeys';
import { useTravelDates } from './useTravelDates';

export interface PreviewPlaceResult {
  scored: ScoredPlace | null;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Forecast + score for a destination the user is previewing from search, before
 * they commit to watching it or starting there. One lazy fetch covering the
 * travel span, scored against it so it re-ranks with filter changes like any
 * place.
 */
export function usePreviewPlace(): PreviewPlaceResult {
  const previewPlace = useAppStore((s) => s.previewPlace);
  const origin = useAppStore((s) => s.origin);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const comfort = useAppStore((s) => s.comfort);

  const { dates, forecastDays } = useTravelDates(timeWindow);

  // No dates means the span is outside the forecast horizon entirely: the fetch
  // would come back at its full 16-day size with nothing to score it against.
  const forecastQuery = useQuery({
    queryKey: forecastQueryKey('forecast-preview', [previewPlace?.key], forecastDays),
    enabled: !!previewPlace && dates.length > 0,
    queryFn: () => fetchDailyForecasts([previewPlace!], { days: forecastDays }),
  });

  const scored = useMemo(() => {
    if (!previewPlace || !forecastQuery.data?.[0]) return null;
    const distanceKm = origin ? haversineKm(origin, previewPlace) : 0;
    return scorePlace({ place: previewPlace, distanceKm }, forecastQuery.data[0], dates, comfort);
  }, [previewPlace, forecastQuery.data, origin, dates, comfort]);

  return {
    scored,
    isLoading: !!previewPlace && forecastQuery.isLoading,
    error: (previewPlace ? forecastQuery.error : null) as Error | null,
  };
}
