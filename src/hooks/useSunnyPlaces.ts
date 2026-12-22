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

const ORIGIN_GRID_STEP = 0.01;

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
  retry: () => void;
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
  const { isBanned } = useBannedFilter();

  const results = useMemo(() => {
    if (!forecastQuery.data) return [];
    return rankPlaces(candidates, forecastQuery.data.slice(1), dates, comfort).filter(
      (r) => !isBanned(r.place),
    );
  }, [forecastQuery.data, candidates, dates, comfort, isBanned]);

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
    retry: () => {
      if (citiesQuery.isError) void citiesQuery.refetch();
      if (forecastQuery.isError) void forecastQuery.refetch();
    },
    candidateCount: candidates.length,
  };
}
