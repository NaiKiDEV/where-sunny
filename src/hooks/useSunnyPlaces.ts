import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { selectCandidates } from '../core/candidates/filter';
import { fetchCities } from '../core/candidates/loadCities';
import { TRAVEL_TIERS } from '../core/candidates/tiers';
import { snapToGrid } from '../core/geo';
import { rankPlaces, scorePlace } from '../core/scoring/rank';
import type { Candidate, ScoredPlace } from '../core/types';
import { fetchDailyForecasts } from '../core/weather/openMeteo';
import { useAppStore } from '../state/store';
import { useBannedFilter } from './useBannedFilter';
import { forecastQueryKey } from './forecastKeys';
import { useTravelDates } from './useTravelDates';

/**
 * Origin is snapped to a ~1 km grid before it enters the query pipeline, so
 * GPS jitter neither refetches forecasts nor shifts distances between renders.
 */
const ORIGIN_GRID_STEP = 0.01;

/**
 * Forecasts are zipped to candidates by array position, so the cache entry
 * must be bound to the exact candidate set it was fetched for - a city
 * dataset update between visits would otherwise misalign persisted forecasts
 * against freshly computed candidates.
 */
function candidateSetKey(candidates: Candidate[]): string {
  let hash = 5381;
  for (const candidate of candidates) {
    for (let i = 0; i < candidate.place.key.length; i++) {
      hash = (Math.imul(hash, 33) ^ candidate.place.key.charCodeAt(i)) >>> 0;
    }
  }
  return `${candidates.length}:${hash.toString(36)}`;
}

export interface SunnyPlacesResult {
  results: ScoredPlace[];
  home: ScoredPlace | null;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  candidateCount: number;
}

export function useSunnyPlaces(): SunnyPlacesResult {
  const origin = useAppStore((s) => s.origin);
  const tier = useAppStore((s) => s.tier);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const inTripActive = useAppStore((s) => s.inTripActive);

  const queryOrigin = useMemo(
    () =>
      origin
        ? { lat: snapToGrid(origin.lat, ORIGIN_GRID_STEP), lon: snapToGrid(origin.lon, ORIGIN_GRID_STEP) }
        : null,
    [origin],
  );

  const citiesQuery = useQuery({
    queryKey: ['cities'],
    queryFn: () => fetchCities(),
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const candidates: Candidate[] = useMemo(() => {
    if (!queryOrigin || !citiesQuery.data) return [];
    return selectCandidates(citiesQuery.data, queryOrigin, TRAVEL_TIERS[tier]);
  }, [queryOrigin, citiesQuery.data, tier]);

  const { dates, forecastDays } = useTravelDates(timeWindow);

  // One fetch per (origin cell, tier, horizon) serves every span that ends
  // inside it, so the four presets still share a single 7-day response and only
  // a range reaching past day 7 widens it. Index 0 is always the origin.
  //
  // The query stays MOUNTED during the In-Trip drive view (so leaving it is
  // instant) but stops refetching on focus: coming back from a lock screen
  // mid-drive would otherwise spend 373-508 kB of cellular data at 7 days (and
  // ~2.3x that at 16) re-fetching up to 300 candidates for a list nobody can see.
  //
  // An empty `dates` means the span sits wholly outside the forecast horizon,
  // so nothing in the response could be scored - and forecastDaysForRange has
  // already widened the request to its 16-day maximum, making this the single
  // most expensive fetch the app can make. Gated, not unmounted: the cached
  // response is still there the moment the range comes back in reach.
  const forecastQuery = useQuery({
    queryKey: forecastQueryKey(
      'forecasts',
      [tier, queryOrigin?.lat, queryOrigin?.lon, candidateSetKey(candidates)],
      forecastDays,
    ),
    enabled: !!queryOrigin && !!citiesQuery.data && dates.length > 0,
    refetchOnWindowFocus: !inTripActive,
    queryFn: () =>
      fetchDailyForecasts([queryOrigin!, ...candidates.map((c) => c.place)], {
        days: forecastDays,
      }),
  });

  const comfort = useAppStore((s) => s.comfort);
  const { codes, isBanned } = useBannedFilter();

  // Built-in bans are stripped from the bundled dataset upstream; this drops the
  // user's own picks reactively (`codes` in the deps repaints on a ban change).
  const results = useMemo(() => {
    if (!forecastQuery.data) return [];
    return rankPlaces(candidates, forecastQuery.data.slice(1), dates, comfort).filter(
      (r) => !isBanned(r.place),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecastQuery.data, candidates, dates, comfort, codes]);

  const home = useMemo(() => {
    if (!forecastQuery.data?.[0] || !origin || !queryOrigin) return null;
    const homeCandidate: Candidate = {
      place: { key: 'home', kind: 'home', name: origin.label, country: '', ...queryOrigin, population: 0 },
      distanceKm: 0,
    };
    return scorePlace(homeCandidate, forecastQuery.data[0], dates, comfort);
  }, [forecastQuery.data, origin, queryOrigin, dates, comfort]);

  return {
    results,
    home,
    isLoading: citiesQuery.isLoading || forecastQuery.isLoading,
    isFetching: citiesQuery.isFetching || forecastQuery.isFetching,
    error: (citiesQuery.error ?? forecastQuery.error) as Error | null,
    candidateCount: candidates.length,
  };
}
