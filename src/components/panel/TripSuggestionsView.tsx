import { useMemo } from 'react';
import type { Suggestion } from '../../core/trip/solver';
import { useTravelDates } from '../../hooks/useTravelDates';
import { useTripSuggestions } from '../../hooks/useTripSuggestions';
import { formatDateRangeCompact } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { DateRangeControl } from '../widgets/DateRangeControl';
import { TripSuggestions } from './TripSuggestions';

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

  const { range } = useTravelDates('week');
  const dateLabel = formatDateRangeCompact(range);

  const { result, isLoading, candidateCount } = useTripSuggestions(params, seedTrip);

  const headerSub = origin
    ? `From ${origin.label} · ${candidateCount} ${candidateCount === 1 ? 'place' : 'places'} in range`
    : dateLabel;

  const onUse = (suggestion: Suggestion) => {
    acceptSuggestion(suggestion, `Suggested - ${dateLabel}`);
  };

  return (
    <TripSuggestions
      params={params}
      onParamsChange={setSuggestParams}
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
