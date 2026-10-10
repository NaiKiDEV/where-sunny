import { ChevronLeft, Navigation, Route, Sparkles, Wand2 } from 'lucide-react';
import { orderedStops, stopDay, tripDayCount, type Trip } from '../../core/trip/trip';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useDriveRoute } from '../../hooks/useDriveRoute';
import { useTravelDates } from '../../hooks/useTravelDates';
import { useTripPlan } from '../../hooks/useTripPlan';
import {
  dayLabel,
  formatDistance,
  formatDriveTime,
  formatWeekendDate,
  tripDirectionsUrl,
} from '../../lib/format';
import { scoreVar } from '../../lib/scoreColor';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { ButtonPrimary } from '../ui/ButtonPrimary';
import { InsetNote } from '../ui/InsetNote';
import { StatPair } from '../ui/StatPair';
import { DeleteTripButton, ShareTripButton } from './TripActions';
import { TripStopRow } from './TripStopRow';
import {
  dayAvgScore,
  driveChain,
  driveLegsByStopKey,
  isBeyondHorizon,
  itineraryHeaderMeta,
  legKmByStopKey,
  populatedDays,
  stayUrlsByStopKey,
  stopCountLabel,
  totalLegKm,
  tripDateRangeText,
  tripDayDate,
} from './tripItineraryModel';

interface TripItineraryProps {
  trip: Trip;
  onBack: () => void;
  onDeleted: () => void;
}

export function TripItinerary({ trip, onBack, onDeleted }: TripItineraryProps) {
  const renameActiveTrip = useAppStore((s) => s.renameActiveTrip);
  const optimizeTripOrder = useAppStore((s) => s.optimizeTripOrder);
  const enterTripView = useAppStore((s) => s.enterTripView);
  const openSuggest = useAppStore((s) => s.openSuggest);
  const currency = useAppStore((s) => s.currency);
  const system = useAppStore((s) => s.unitSystem);
  const { byKey, isLoading } = useTripPlan(trip);
  const { isBanned } = useBannedFilter();

  const ordered = orderedStops(trip).filter((stop) => !isBanned(stop.place));
  const dayCount = tripDayCount(trip);

  const pinnableStopCount = trip.stops.filter((stop) => stop.place.kind !== 'home').length;
  const { dates } = useTravelDates('week');

  const legByKey = legKmByStopKey(trip.origin, ordered);
  const visibleTotalKm = totalLegKm(legByKey, ordered);

  const chain = driveChain(trip.origin, ordered);
  const directions = tripDirectionsUrl(chain);
  const { route: driveRoute } = useDriveRoute(chain.length >= 2 ? chain : null);
  const driveLegByKey = driveLegsByStopKey(driveRoute?.legs, !!trip.origin, ordered);
  const stayUrlByKey = stayUrlsByStopKey(ordered, dates, currency);

  const canOptimize = trip.origin !== undefined && trip.stops.length >= 3;
  const headerMeta = itineraryHeaderMeta(trip, tripDateRangeText(dates, dayCount), isLoading);
  const renderedDays = populatedDays(ordered, dayCount);
  const avgSun = dayAvgScore(ordered, byKey);

  return (
    <section className="itinerary-screen" aria-label={trip.name}>
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button type="button" className="back-button" onClick={onBack} aria-label="Back to trips">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <div className="itinerary-heading">
            <input
              key={trip.id}
              className="trip-name-input"
              defaultValue={trip.name}
              aria-label="Trip name"
              placeholder="Name this trip"
              onBlur={(e) => renameActiveTrip(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              }}
            />
            {headerMeta && <p className="itinerary-dates">{headerMeta}</p>}
          </div>
        </div>
      </header>

      {trip.stops.length === 0 ? (
        <InsetNote icon={Route} className="itinerary-empty">
          No stops yet. Add places from the map, a search, or any place's detail
          - they land here. The arrows reorder a stop inside its day; the Day
          pill moves it to another one.
        </InsetNote>
      ) : (
        <>
          <div className="itinerary-summary">
            <StatPair
              label="Driving"
              value={driveRoute ? formatDriveTime(driveRoute.totalMinutes) : '-'}
            />
            <StatPair label="Distance" value={formatDistance(visibleTotalKm, system)} />
            <StatPair
              label="Avg sun"
              value={<span className="itinerary-summary-amber">{avgSun ?? '-'}</span>}
            />
          </div>

          <div className="itinerary-days">
            {renderedDays.map((day, index) => {
              const dayStops = ordered.filter((s) => stopDay(s) === day);
              const beyond = isBeyondHorizon(dates, day);
              const headerDate = tripDayDate(dates, day);
              const isLastRailDay = index === renderedDays.length - 1;
              const dotScore = dayAvgScore(dayStops, byKey);
              return (
                <div className="trip-day" key={day}>
                  <div className="itinerary-rail" aria-hidden="true">
                    <span
                      className="itinerary-dot"
                      style={{
                        background:
                          dotScore !== null ? scoreVar(dotScore) : 'var(--color-line-strong)',
                      }}
                    />
                    {!isLastRailDay && <span className="itinerary-line" />}
                  </div>
                  <div className="itinerary-body">
                    <div className="trip-day-head">
                      <span className="trip-day-badge">Day {day}</span>
                      <span className="trip-day-date">
                        {beyond ? formatWeekendDate(headerDate) : dayLabel(headerDate)}
                      </span>
                      {beyond && <span className="trip-day-note">no forecast yet</span>}
                      <span className="trip-day-count">{stopCountLabel(dayStops.length)}</span>
                    </div>
                    <ol className="trip-stops">
                      {dayStops.map((stop, i) => (
                        <TripStopRow
                          key={stop.placeKey}
                          stop={stop}
                          legKm={legByKey.get(stop.placeKey) ?? null}
                          driveLeg={driveLegByKey.get(stop.placeKey) ?? null}
                          insight={byKey.get(stop.placeKey)}
                          stayUrl={stayUrlByKey.get(stop.placeKey)}
                          dayCount={dayCount}
                          dayStopCount={dayStops.length}
                          isFirstInDay={i === 0}
                          isLastInDay={i === dayStops.length - 1}
                        />
                      ))}
                    </ol>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <div className="trip-footer">
        {trip.stops.length > 0 && (
          <ButtonPrimary
            icon={Navigation}
            label="Start trip view"
            onClick={() => enterTripView(trip.id)}
            fullWidth
          />
        )}
        <div className="trip-footer-tools">
          {directions && (
            <a
              className="button-ghost touch-target trip-directions"
              href={directions.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation className="button-ghost-icon" size={18} strokeWidth={2} aria-hidden />
              <span className="button-ghost-label">Open in Maps ↗</span>
            </a>
          )}
          {canOptimize && (
            <ButtonGhost icon={Wand2} label="Optimize order" onClick={optimizeTripOrder} />
          )}
          <ButtonGhost
            icon={Sparkles}
            label={pinnableStopCount > 0 ? 'Fill out this trip' : 'Suggest stops'}
            onClick={() => openSuggest(trip.id)}
          />
          {trip.stops.length > 0 && <ShareTripButton trip={trip} />}
          {directions?.truncated && (
            <p className="trip-directions-note">
              Maps takes 9 waypoints - the last {directions.droppedPoints}{' '}
              {directions.droppedPoints === 1 ? 'stop is' : 'stops are'} not in
              this link.
            </p>
          )}
        </div>
        <div className="trip-footer-danger">
          <DeleteTripButton key={trip.id} trip={trip} onDeleted={onDeleted} />
        </div>
      </div>
    </section>
  );
}
