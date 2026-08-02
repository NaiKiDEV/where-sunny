import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { haversineKm } from '../core/geo';
import { scorePlace } from '../core/scoring/rank';
import type { ScoredPlace } from '../core/types';
import { fetchDailyForecasts } from '../core/weather/openMeteo';
import { useAppStore } from '../state/store';
import { useBannedFilter } from './useBannedFilter';
import { forecastQueryKey } from './forecastKeys';
import { useTravelDates } from './useTravelDates';

export interface PinnedPlacesResult {
  pinnedScored: ScoredPlace[];
  isLoading: boolean;
}

/**
 * Forecasts + scores for the user's places of interest. Pins are independent
 * of tier/radius - they always get data, no matter how niche or far away.
 */
export function usePinnedPlaces(): PinnedPlacesResult {
  const pinned = useAppStore((s) => s.pinned);
  const origin = useAppStore((s) => s.origin);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const comfort = useAppStore((s) => s.comfort);
  const inTripActive = useAppStore((s) => s.inTripActive);

  const { dates, forecastDays } = useTravelDates(timeWindow);

  // Mounted but focus-frozen during the In-Trip drive view, same as the main
  // finder query - the pins list is not on screen there either. Also gated on
  // having dates: an unforecastable span asks for the full 16 days and then has
  // nothing to score the response against.
  const pinKeys = pinned.map((p) => p.key).join(',');
  const forecastQuery = useQuery({
    queryKey: forecastQueryKey('forecasts-pins', [pinKeys], forecastDays),
    enabled: pinned.length > 0 && dates.length > 0,
    refetchOnWindowFocus: !inTripActive,
    queryFn: () => fetchDailyForecasts(pinned, { days: forecastDays }),
  });

  const { codes, isBanned } = useBannedFilter();

  // Banning HIDES a pin's forecast reactively; the saved pin itself is never
  // removed, so un-banning brings it straight back.
  const pinnedScored = useMemo(() => {
    if (!forecastQuery.data) return [];
    const scored: ScoredPlace[] = [];
    pinned.forEach((place, i) => {
      const distanceKm = origin ? haversineKm(origin, place) : 0;
      const result = scorePlace({ place, distanceKm }, forecastQuery.data[i], dates, comfort);
      if (result) scored.push(result);
    });
    return scored.filter((p) => !isBanned(p.place)); // user's own order, not score order
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecastQuery.data, pinned, origin, dates, comfort, codes]);

  return { pinnedScored, isLoading: pinned.length > 0 && forecastQuery.isLoading };
}
