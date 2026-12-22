import { useMemo } from 'react';
import { snapToGrid } from '../core/geo';
import { MUST_INCLUDE_MAX_KEYS, solveTrip } from '../core/trip/solver';
import type { SolverParams, SolverPlace, SolverResult } from '../core/trip/solver';
import type { Trip } from '../core/trip/trip';
import type { Origin, ScoredDay } from '../core/types';
import { useAppStore } from '../state/store';
import { useSunnyPlaces } from './useSunnyPlaces';
import { useTravelDates } from './useTravelDates';

const ORIGIN_GRID_STEP = 0.01;

type SeededSolverParams = SolverParams & { mustIncludeKeys?: string[] };

export interface TripSuggestionsResult {
  result: SolverResult | null;
  isLoading: boolean;
  isError: boolean;
  retry: () => void;
  dates: string[];
  candidateCount: number;
}

export function useTripSuggestions(
  params: SolverParams,
  seedTrip: Trip | null,
): TripSuggestionsResult {
  const origin = useAppStore((s) => s.origin);
  const { results, home, isLoading, isFetching, error, retry } = useSunnyPlaces();
  const isError = error !== null && !isFetching;
  const isPending = isLoading || (error !== null && isFetching);

  const { dates } = useTravelDates('week');

  const solverOrigin = useMemo<Origin | null>(
    () =>
      origin
        ? {
            ...origin,
            lat: snapToGrid(origin.lat, ORIGIN_GRID_STEP),
            lon: snapToGrid(origin.lon, ORIGIN_GRID_STEP),
          }
        : null,
    [origin],
  );

  const places = useMemo<SolverPlace[]>(
    () =>
      results.map((scored) => ({
        key: scored.place.key,
        place: scored.place,
        scoreByDate: scoresForDates(scored.days, dates),
      })),
    [results, dates],
  );

  const originScoreByDate = useMemo<(number | null)[]>(
    () => (home ? scoresForDates(home.days, dates) : dates.map(() => null)),
    [home, dates],
  );

  const { maxDriveMinutesPerDay, shape, minNights } = params;
  const pinnable = (seedTrip?.stops ?? []).filter((stop) => stop.place.kind !== 'home');
  const seedKey =
    pinnable.length > MUST_INCLUDE_MAX_KEYS
      ? ''
      : pinnable.map((stop) => stop.placeKey).join(',');

  const result = useMemo<SolverResult | null>(() => {
    if (isPending || isError || solverOrigin === null || dates.length === 0) return null;

    const mustIncludeKeys = seedKey === '' ? [] : seedKey.split(',');
    const solverParams: SeededSolverParams = {
      maxDriveMinutesPerDay,
      shape,
      minNights,
      ...(mustIncludeKeys.length > 0 ? { mustIncludeKeys } : {}),
    };

    return solveTrip({
      origin: solverOrigin,
      originScoreByDate,
      dates,
      places,
      params: solverParams,
    });
  }, [
    isPending,
    isError,
    solverOrigin,
    dates,
    places,
    originScoreByDate,
    maxDriveMinutesPerDay,
    shape,
    minNights,
    seedKey,
  ]);

  return {
    result,
    isLoading: solverOrigin !== null && isPending,
    isError,
    retry,
    dates,
    candidateCount: places.length,
  };
}

function scoresForDates(days: ScoredDay[], dates: string[]): (number | null)[] {
  const byDate = new Map<string, number>(days.map((day) => [day.date, day.score]));
  return dates.map((date) => byDate.get(date) ?? null);
}
