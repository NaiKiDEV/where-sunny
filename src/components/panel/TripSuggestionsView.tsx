import { useMemo } from 'react';
import type { Suggestion } from '../../core/trip/solver';
import { useTravelDates } from '../../hooks/useTravelDates';
import { useTripSuggestions } from '../../hooks/useTripSuggestions';
import { formatDateRangeCompact } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { DateRangeControl } from '../widgets/TopControls';
import { TripSuggestions } from './TripSuggestions';

/**
 * Container for the trip solver: store and hook in, presentational surface out.
 *
 * TripSuggestions is deliberately prop-only so it could be built in parallel with
 * the hook, and keeping the wiring here means the surface stays renderable from
 * anywhere later (the finder, a share link) without untangling it from the trips
 * view it currently lives in.
 */
export function TripSuggestionsView() {
  const params = useAppStore((s) => s.suggestParams);
  const setSuggestParams = useAppStore((s) => s.setSuggestParams);
  const closeSuggest = useAppStore((s) => s.closeSuggest);
  const acceptSuggestion = useAppStore((s) => s.acceptSuggestion);
  const seedTripId = useAppStore((s) => s.suggestSeedTripId);
  const trips = useAppStore((s) => s.trips);
  const unitSystem = useAppStore((s) => s.unitSystem);
  const origin = useAppStore((s) => s.origin);

  const seedTrip = useMemo(
    () => (seedTripId === null ? null : (trips.find((t) => t.id === seedTripId) ?? null)),
    [seedTripId, trips],
  );

  // 'week' matches TripsView's own fallback, not the finder's preset: a one-day
  // span is a meaningful finder question but a meaningless trip.
  const { range } = useTravelDates('week');
  const dateLabel = formatDateRangeCompact(range);

  const { result, isLoading, candidateCount } = useTripSuggestions(params, seedTrip);

  // The dates already have their own chip in the controls below, so the
  // header names what the search actually covers instead of repeating them -
  // falling back to the span only pre-origin, when there is nothing else to
  // report yet.
  const headerSub = origin
    ? `From ${origin.label} · ${candidateCount} ${candidateCount === 1 ? 'place' : 'places'} in range`
    : dateLabel;

  const onUse = (suggestion: Suggestion) => {
    // Named for the span it answers, so several saved suggestions stay tellable
    // apart in the trip tabs.
    acceptSuggestion(suggestion, `Suggested - ${dateLabel}`);
  };

  return (
    <TripSuggestions
      params={params}
      onParamsChange={setSuggestParams}
      // Store-connected, so it is built here and handed down: TripSuggestions
      // reads nothing itself. It drives the one global `dateRange`, so changing
      // the span here changes it for the finder too - deliberate, since the
      // dates you are planning for are a single fact about the trip.
      dateControl={<DateRangeControl variant='inset' />}
      result={result}
      isLoading={isLoading}
      headerSub={headerSub}
      seedTripName={seedTrip?.name ?? null}
      unitSystem={unitSystem}
      onUse={onUse}
      onBack={closeSuggest}
    />
  );
}
