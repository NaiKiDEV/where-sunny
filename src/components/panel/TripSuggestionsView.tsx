import { useEffect, useMemo } from 'react';
import type { Suggestion } from '../../core/trip/solver';
import { useTravelDates } from '../../hooks/useTravelDates';
import { useTripSuggestions } from '../../hooks/useTripSuggestions';
import { formatDateRangeCompact } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { DateRangeControl } from '../widgets/DateRangeControl';
import { TripSuggestions } from './TripSuggestions';
import { suggestionName } from './tripSuggestionName';

interface TripSuggestionsViewProps {
  onShowMap?: () => void;
}

export function TripSuggestionsView({ onShowMap }: TripSuggestionsViewProps) {
  const params = useAppStore((s) => s.suggestParams);
  const setSuggestParams = useAppStore((s) => s.setSuggestParams);
  const closeSuggest = useAppStore((s) => s.closeSuggest);
  const acceptSuggestion = useAppStore((s) => s.acceptSuggestion);
  const shownKind = useAppStore((s) => s.suggestPreview?.kind ?? null);
  const setSuggestPreview = useAppStore((s) => s.setSuggestPreview);
  const seedTripId = useAppStore((s) => s.suggestSeedTripId);
  const trips = useAppStore((s) => s.trips);
  const unitSystem = useAppStore((s) => s.unitSystem);
  const origin = useAppStore((s) => s.origin);

  const seedTrip = useMemo(
    () => (seedTripId === null ? null : (trips.find((t) => t.id === seedTripId) ?? null)),
    [seedTripId, trips],
  );

  const { range } = useTravelDates('week');
  const { result, isLoading, isError, retry, candidateCount } = useTripSuggestions(params, seedTrip);

  useEffect(() => {
    if (isLoading) return;
    const drawable = (result?.suggestions ?? []).filter((s) => s.stops.length > 0);
    const shown = useAppStore.getState().suggestPreview?.kind;
    setSuggestPreview(drawable.find((s) => s.kind === shown) ?? drawable[0] ?? null);
  }, [result, isLoading, setSuggestPreview]);

  const headerSub = origin
    ? `From ${origin.label} · ${candidateCount} ${candidateCount === 1 ? 'place' : 'places'} in range`
    : formatDateRangeCompact(range);

  const onShow = (suggestion: Suggestion) => {
    setSuggestPreview(suggestion);
    onShowMap?.();
  };

  return (
    <TripSuggestions
      params={params}
      onParamsChange={setSuggestParams}
      dateControl={<DateRangeControl variant="inset" />}
      result={result}
      isLoading={isLoading}
      onRetry={isError ? retry : undefined}
      headerSub={headerSub}
      seedTripName={seedTrip?.name ?? null}
      keepsStops={seedTrip?.stops.some((stop) => stop.place.kind !== 'home') ?? false}
      unitSystem={unitSystem}
      shownKind={shownKind}
      isMapCovered={onShowMap !== undefined}
      onShow={onShow}
      onUse={(suggestion) => acceptSuggestion(suggestion, suggestionName(suggestion.stops))}
      onBack={closeSuggest}
    />
  );
}
