import { useMemo } from 'react';
import { snapToGrid } from '../core/geo';
import { MUST_INCLUDE_MAX_KEYS, solveTrip } from '../core/trip/solver';
import type { SolverParams, SolverPlace, SolverResult } from '../core/trip/solver';
import type { Trip } from '../core/trip/trip';
import type { Origin, ScoredDay } from '../core/types';
import { useAppStore } from '../state/store';
import { useSunnyPlaces } from './useSunnyPlaces';
import { useTravelDates } from './useTravelDates';

/**
 * Mirrors ORIGIN_GRID_STEP in useSunnyPlaces, which is module-private there.
 * The solver has to measure its legs from the same point the home forecast was
 * fetched for, and snapping keeps GPS jitter from quietly re-ordering
 * suggestions between renders. Keep the two values in step.
 */
const ORIGIN_GRID_STEP = 0.01;

/**
 * `mustIncludeKeys` - the "suggest the rest of this trip" input - is an optional
 * field on SolverParams that arrives in a separate change, so it is widened in
 * here rather than assumed. Handing solveTrip a property it does not yet read is
 * harmless; failing to compile against the solver as it stands would not be.
 */
type SeededSolverParams = SolverParams & { mustIncludeKeys?: string[] };

export interface TripSuggestionsResult {
  /** Null until there is enough input to solve (no origin, no dates, forecasts still loading). */
  result: SolverResult | null;
  isLoading: boolean;
  /** The travel dates the suggestions were solved over - the UI labels what it answered. */
  dates: string[];
  /** How many places the search actually considered, after banned-country filtering. */
  candidateCount: number;
}

/**
 * The solver's data path: itineraries over the forecasts the finder already has.
 *
 * **It issues no requests of its own.** useSunnyPlaces owns the single batched
 * call that scores every candidate in the current tier, and React Query serves
 * this second subscriber from that same cache entry under the same key - so
 * opening the solver, and dragging its controls, costs nothing on the network.
 * That is the entire reason the feature is affordable (docs/plans/trip-solver.md,
 * "Request budget"): anything here that reached for fetchDailyForecasts, or
 * opened a query of its own, would break it.
 *
 * solveTrip is pure and measured at 0.1-11.5 ms, so it runs on the main thread
 * inside a useMemo - no worker, no debounce, no effect-and-state round trip.
 */
export function useTripSuggestions(
  params: SolverParams,
  seedTrip: Trip | null,
): TripSuggestionsResult {
  const origin = useAppStore((s) => s.origin);
  const { results, home, isLoading } = useSunnyPlaces();

  // 'week' matches the other trip surfaces (useTripPlan, TripsView): a solver
  // answering the 'today' preset would be planning a one-day trip. It cannot
  // outrun the finder's own fetch either - forecastDaysForRange floors at
  // FORECAST_DAYS, so the cached response always covers a week, and once the
  // user picks an explicit dateRange both fallbacks resolve to the same span.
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

  // No filtering here: useSunnyPlaces already drops banned countries out of
  // `results`, so the ban list reaches the solver one hop up. Re-running it
  // would only be a second place to forget.
  const places = useMemo<SolverPlace[]>(
    () =>
      results.map((scored) => ({
        key: scored.place.key,
        place: scored.place,
        scoreByDate: scoresForDates(scored.days, dates),
      })),
    [results, dates],
  );

  // A missing home forecast means there is no staying-home control, and all-null
  // is the honest way to say so: solveTrip reads it as "the comparison could not
  // be made" and reports stayingHomeAvg null, where a fabricated baseline would
  // silently decide whether a trip is worth taking.
  const originScoreByDate = useMemo<(number | null)[]>(
    () => (home ? scoresForDates(home.days, dates) : dates.map(() => null)),
    [home, dates],
  );

  // Params are consumed field by field rather than by object identity: the
  // caller is free to rebuild the literal on every render, and keying a beam
  // search on identity would re-run it on each one. `results`, `home` and
  // `dates` are all memoised upstream, so they are safe to depend on directly.
  const { maxDriveMinutesPerDay, shape, minNights } = params;
  // The origin is where the itinerary starts, not a stop to plan around, and it
  // is never in `places` - so pinning it would decline every seeded solve. A
  // user who added their own location to the cart is the common way this
  // happens, and refusing to answer them would look like a bug.
  const pinnable = (seedTrip?.stops ?? []).filter((stop) => stop.place.kind !== 'home');
  // Past the solver's cap it honours no keys at all and declines outright
  // (all-or-nothing, by design). Pinning anyway would turn "fill out this trip"
  // into a guaranteed refusal, so the seed is dropped and the solve answers the
  // unconstrained question instead. The store then declines to write back over
  // stops the suggestion does not contain, so nothing hand-built is lost.
  const seedKey =
    pinnable.length > MUST_INCLUDE_MAX_KEYS
      ? ''
      : pinnable.map((stop) => stop.placeKey).join(',');

  const result = useMemo<SolverResult | null>(() => {
    // Only these three are "not an answer yet". A SolverResult with no
    // suggestions and a declineReason is a real answer - the generator is
    // allowed to decline - and must never collapse into a loading state.
    if (isLoading || solverOrigin === null || dates.length === 0) return null;

    const mustIncludeKeys = seedKey === '' ? [] : seedKey.split(',');
    // Pinned stops go through unfiltered even when the tier no longer contains
    // one: an itinerary that quietly drops a stop the user built is worse than
    // a solver that declines and says it cannot honour the seed.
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
    isLoading,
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
    // Without an origin nothing is on its way, so this is an empty state to
    // prompt into rather than a spinner to wait out.
    isLoading: solverOrigin !== null && isLoading,
    dates,
    candidateCount: places.length,
  };
}

/**
 * A place's scores lined up with `dates`, matched by date and never by position.
 *
 * `ScoredPlace.days` spans the whole fetched horizon - at least seven days, even
 * when the user's range is one - so its indices are not the range's. A date the
 * forecast cannot speak to is null, never 0: the solver treats null as
 * unscoreable and refuses to build a stay across it, while a 0 is a real,
 * terrible day it would happily average into one.
 */
function scoresForDates(days: ScoredDay[], dates: string[]): (number | null)[] {
  const byDate = new Map<string, number>(days.map((day) => [day.date, day.score]));
  return dates.map((date) => byDate.get(date) ?? null);
}
