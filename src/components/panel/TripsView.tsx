import { Compass, Plus } from 'lucide-react';
import { orderedStops, stopDay, tripDayCount, type Trip } from '../../core/trip/trip';
import { useActiveTrip } from '../../hooks/useActiveTrip';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useTravelDates } from '../../hooks/useTravelDates';
import { useTripPlan } from '../../hooks/useTripPlan';
import { formatDistance } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { ButtonPrimary } from '../ui/ButtonPrimary';
import { ScreenHeader } from '../ui/ScreenHeader';
import { SectionLabel } from '../ui/SectionLabel';
import { TripCard } from '../ui/TripCard';
import { TripItinerary } from './TripItinerary';
import {
  dayAvgScore,
  legKmByStopKey,
  stopCountLabel,
  totalLegKm,
  tripDateRangeText,
} from './tripItineraryModel';
import { TripSuggestionsView } from './TripSuggestionsView';

interface TripListCardProps {
  trip: Trip;
  active: boolean;
  onOpen: () => void;
}

function TripListCard({ trip, active, onOpen }: TripListCardProps) {
  const system = useAppStore((s) => s.unitSystem);
  const { isBanned } = useBannedFilter();
  const { byKey, isLoading } = useTripPlan(trip);
  const { dates } = useTravelDates('week');

  const ordered = orderedStops(trip).filter((stop) => !isBanned(stop.place));
  const dayCount = tripDayCount(trip);

  const stopWord = stopCountLabel(trip.stops.length);
  const dateRangeText = tripDateRangeText(dates, dayCount);
  const when = dateRangeText
    ? `${dateRangeText} · ${stopWord}`
    : trip.stops.length > 0
      ? stopWord
      : 'No stops yet';

  const days: number[] = isLoading
    ? []
    : Array.from({ length: dayCount }, (_, i) => {
        const dayStops = ordered.filter((s) => stopDay(s) === i + 1);
        return dayAvgScore(dayStops, byKey) ?? 0;
      });

  const legKmTotal = totalLegKm(legKmByStopKey(trip.origin, ordered), ordered);

  return (
    <TripCard
      name={trip.name}
      when={when}
      days={days}
      stops={ordered.length > 0 ? ordered.map((s) => s.place.name).join(' · ') : 'No stops yet'}
      distance={ordered.length > 0 ? formatDistance(legKmTotal, system) : ''}
      active={active}
      onClick={onOpen}
    />
  );
}

interface TripsViewProps {
  onShowMap?: () => void;
}

export function TripsView({ onShowMap }: TripsViewProps) {
  const trips = useAppStore((s) => s.trips);
  const activeTripId = useAppStore((s) => s.activeTripId);
  const createTrip = useAppStore((s) => s.createTrip);
  const setActiveTrip = useAppStore((s) => s.setActiveTrip);
  const openSuggest = useAppStore((s) => s.openSuggest);
  const suggestOpen = useAppStore((s) => s.suggestOpen);

  const itineraryOpen = useAppStore((s) => s.itineraryOpen);
  const setItineraryOpen = useAppStore((s) => s.setItineraryOpen);

  const activeTrip = useActiveTrip();

  if (suggestOpen) return <TripSuggestionsView onShowMap={onShowMap} />;

  const openTrip = (id: string) => {
    setActiveTrip(id);
    setItineraryOpen(true);
  };

  const startBlankTrip = () => {
    createTrip();
    setItineraryOpen(true);
  };

  if (itineraryOpen && activeTrip) {
    return (
      <div className="trips-view">
        <TripItinerary
          trip={activeTrip}
          onBack={() => setItineraryOpen(false)}
          onDeleted={() => setItineraryOpen(false)}
          onShowMap={onShowMap}
        />
      </div>
    );
  }

  return (
    <div className="trips-view">
      <ScreenHeader
        title="Trips"
        sub="Plan a route through sunny places, day by day."
      />
      <div className="trip-start-row">
        <ButtonPrimary
          icon={Compass}
          label="Suggest a trip"
          onClick={() => openSuggest(null)}
          fullWidth
        />
        <ButtonGhost icon={Plus} label="New trip" onClick={startBlankTrip} />
      </div>
      {trips.length > 0 && (
        <>
          <SectionLabel text="Your trips" meta={`${trips.length} saved`} />
          <ul className="trip-list">
            {trips.map((trip) => (
              <li key={trip.id}>
                <TripListCard
                  trip={trip}
                  active={trip.id === activeTripId}
                  onOpen={() => openTrip(trip.id)}
                />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
