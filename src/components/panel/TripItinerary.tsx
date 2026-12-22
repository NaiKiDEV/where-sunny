import { ChevronLeft, Compass, MapPinned, Navigation, Route } from 'lucide-react';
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
import { isDimScore, scoreVar } from '../../lib/scoreColor';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { ButtonPrimary } from '../ui/ButtonPrimary';
import { IconButton } from '../ui/IconButton';
import { InsetNote } from '../ui/InsetNote';
import { PanelFooter } from '../ui/PanelFooter';
import { StatPair } from '../ui/StatPair';
import { TripMenu } from './TripMenu';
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
  onShowMap?: () => void;
}

export function TripItinerary({ trip, onBack, onDeleted, onShowMap }: TripItineraryProps) {
  const renameActiveTrip = useAppStore((s) => s.renameActiveTrip);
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
          {onShowMap && trip.stops.length > 0 && (
            <IconButton
              icon={MapPinned}
              label="Show the route on the map"
              onClick={onShowMap}
              className="itinerary-header-action"
              size={20}
            />
          )}
          <TripMenu key={trip.id} trip={trip} canOptimize={canOptimize} onDeleted={onDeleted} />
        </div>
      </header>

      {trip.stops.length === 0 ? (
        <InsetNote icon={Route} className="itinerary-empty">
          No stops yet. Open any place on the map or in search and choose Add to trip.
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
              value={<span
                  className={
                    avgSun !== null && !isDimScore(avgSun) ? 'itinerary-summary-amber' : undefined
                  }
                >
                  {avgSun ?? '-'}
                </span>}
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
                          number={ordered.indexOf(stop) + 1}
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

      <ButtonGhost
        icon={Compass}
        label={pinnableStopCount > 0 ? 'Suggest more stops' : 'Suggest stops'}
        onClick={() => openSuggest(trip.id)}
        fullWidth
      />
      {directions?.truncated && (
        <p className="trip-directions-note">
          Maps takes 9 waypoints. The last {directions.droppedPoints}{' '}
          {directions.droppedPoints === 1 ? 'stop is' : 'stops are'} not in the Maps link.
        </p>
      )}

      {trip.stops.length > 0 && (
        <PanelFooter>
          <ButtonPrimary
            icon={Navigation}
            label="Start trip"
            onClick={() => enterTripView(trip.id)}
          />
          {directions && (
            <a
              className="button-ghost touch-target"
              href={directions.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="button-ghost-label">Open in Maps ↗</span>
            </a>
          )}
        </PanelFooter>
      )}
    </section>
  );
}
