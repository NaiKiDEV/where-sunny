import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import {
  ChevronLeft,
  Clock,
  CloudSun,
  Compass,
  Gauge,
  Luggage,
  MapPin,
  Navigation,
  Route,
  Star,
  Thermometer,
} from 'lucide-react';
import type { ScoredDay, ScoredPlace } from '../../core/types';
import { isNotableTerrain, terrainOf, TERRAIN_LABEL } from '../../core/candidates/feature';
import { useDriveRoute } from '../../hooks/useDriveRoute';
import { usePlaceForecast } from '../../hooks/usePlaceForecast';
import { usePlaceInsight } from '../../hooks/usePlaceInsight';
import { useTravelDates } from '../../hooks/useTravelDates';
import {
  countryDisplayName,
  countryFlag,
  dayLabel,
  dayOfMonth,
  describeWeather,
  directionsUrl,
  formatDistance,
  formatDriveTime,
  formatElevation,
  formatSunHours,
  formatTemp,
  formatTempBare,
  formatWind,
  shortDayLabel,
  type TempUnit,
  uvBand,
} from '../../lib/format';
import { scoreColor } from '../../lib/scoreColor';
import { scoreWord } from '../../lib/scoreLabel';
import { weatherVisual } from '../../lib/weatherIcon';
import { useAppStore } from '../../state/store';
import { FlightLinks } from '../flights/FlightLinks';
import { AboutPlace } from './AboutPlace';
import { AirQualityNote } from './AirQualityNote';
import { AnomalyNote } from './AnomalyNote';
import { BestWindowChip } from './BestWindowChip';
import { CalendarNote } from './CalendarNote';
import { ClimateProfile } from './ClimateProfile';
import { ConsensusBlock } from './ConsensusBlock';
import { DetailSection } from './DetailSection';
import { NearbyPoi } from './NearbyPoi';
import { NightSkyNote } from './NightSkyNote';
import { OutlookStrip } from './OutlookStrip';
import { PracticalInfo } from './PracticalInfo';
import { ScoreBreakdown } from './ScoreBreakdown';
import { SeaConditions } from './SeaConditions';
import { SharePlaceButton } from './SharePlaceButton';
import { SnowNote } from './SnowNote';
import { StayLinks } from './StayLinks';
import { SunTimeline } from './SunTimeline';
import { WatchDatesButton } from './WatchDatesButton';

/**
 * Feels-like overnight low at which a night stops being restful without air
 * conditioning - the classic Mediterranean-August trip-killer, and the one
 * number a sunshine score cannot express. Below it the line stays silent.
 */
const WARM_NIGHT_MIN_C = 22;

function DayChip({
  day,
  unit,
  isActive,
  isInWindow,
  onClick,
}: {
  day: ScoredDay;
  unit: TempUnit;
  isActive: boolean;
  isInWindow: boolean;
  onClick: () => void;
}) {
  const { Icon, color } = weatherVisual(day.weatherCode);
  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      // Roving tab stop: the strip is a single stop and the arrow keys move
      // inside it, so seven chips never cost seven tabs (DESIGN-LANGUAGE §7.1).
      tabIndex={isActive ? 0 : -1}
      // The visible chip is a glyph, a date and a temperature; spelled out here
      // so it does not read as an unlabelled button.
      aria-label={`${shortDayLabel(day.date)} ${dayOfMonth(day.date)}, ${describeWeather(day.weatherCode)}, ${formatTemp(day.tempMax, unit)}, sun score ${day.score}`}
      className={`day-chip${isActive ? ' is-active' : ''}${isInWindow ? ' is-window' : ''}`}
      style={{ '--chip-score': scoreColor(day.score) } as CSSProperties}
      onClick={onClick}
    >
      <span className="day-chip-label">
        {shortDayLabel(day.date)}{' '}
        <span className="day-chip-date">{dayOfMonth(day.date)}</span>
      </span>
      <Icon size={18} strokeWidth={2} color={color} aria-hidden />
      <span className="day-chip-temp">{formatTemp(day.tempMax, unit)}</span>
    </button>
  );
}

export function PlaceDetail({ scored }: { scored: ScoredPlace }) {
  const closeDetail = useAppStore((s) => s.closeDetail);
  const setOrigin = useAppStore((s) => s.setOrigin);
  const origin = useAppStore((s) => s.origin);
  const unit = useAppStore((s) => s.unit);
  const system = useAppStore((s) => s.unitSystem);
  const currency = useAppStore((s) => s.currency);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const pinned = useAppStore((s) => s.pinned);
  const addPin = useAppStore((s) => s.addPin);
  const removePin = useAppStore((s) => s.removePin);
  const trips = useAppStore((s) => s.trips);
  const activeTripId = useAppStore((s) => s.activeTripId);
  const addToTrip = useAppStore((s) => s.addToTrip);
  const removeFromTrip = useAppStore((s) => s.removeFromTrip);

  const [activeDate, setActiveDate] = useState(scored.best.date);
  const dayStripRef = useRef<HTMLDivElement>(null);
  const day = scored.days.find((d) => d.date === activeDate) ?? scored.best;
  const weatherLabel = describeWeather(day.weatherCode);
  const { Icon: WeatherGlyph, color: weatherColor } = weatherVisual(day.weatherCode);
  // One travel span drives every dated section below: which chips read as
  // "in your window", which holidays land on the trip, and the dates baked into
  // the flight and lodging links.
  const travel = useTravelDates(timeWindow);
  const windowDates = new Set(travel.dates);

  const insight = usePlaceInsight(scored.place);
  const extended = usePlaceForecast(scored.place);
  const consensus = insight.consensusByDate.get(day.date);
  const hours = insight.hoursByDate.get(day.date) ?? [];

  const { place } = scored;
  const terrain = terrainOf(place.elevation);
  const elevationText =
    place.elevation === undefined
      ? null
      : `${isNotableTerrain(terrain) ? `${TERRAIN_LABEL[terrain]} · ` : ''}${formatElevation(place.elevation, system)}`;
  const isHome = place.kind === 'home';
  const pinKey = place.kind === 'pin' ? place.key : `p:${place.key}`;
  const isPinned = pinned.some((p) => p.key === pinKey);

  const { route: driveRoute } = useDriveRoute(
    !isHome && origin
      ? [
          { lat: origin.lat, lon: origin.lon },
          { lat: place.lat, lon: place.lon },
        ]
      : null,
  );
  const driveText = driveRoute
    ? driveRoute.totalMinutes < 60
      ? `${formatDriveTime(driveRoute.totalMinutes)} drive`
      : `about ${formatDriveTime(driveRoute.totalMinutes)} by car`
    : null;

  const togglePin = () => {
    if (isPinned) {
      removePin(pinKey);
    } else {
      addPin({ ...place, kind: 'pin', key: pinKey });
    }
  };

  const activeTrip = trips.find((t) => t.id === activeTripId) ?? null;
  const inTrip = activeTrip?.stops.some((s) => s.placeKey === place.key) ?? false;
  const toggleTrip = () => (inTrip ? removeFromTrip(place.key) : addToTrip(place));

  const startFromHere = () => setOrigin({ lat: place.lat, lon: place.lon, label: place.name });

  // Declaring role="tablist" buys the arrow-key contract too (DESIGN-LANGUAGE
  // §7.1): left/right wrap through the days, Home/End jump to the ends, and
  // selection follows focus - there is no cost to landing on a day here.
  const onDayStripKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const dates = scored.days.map((d) => d.date);
    const last = dates.length - 1;
    const current = dates.indexOf(day.date);
    let next: number;
    if (e.key === 'ArrowRight') next = current === last ? 0 : current + 1;
    else if (e.key === 'ArrowLeft') next = current <= 0 ? last : current - 1;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = last;
    else return;
    const nextDate = dates[next];
    if (!nextDate) return;
    e.preventDefault();
    setActiveDate(nextDate);
    dayStripRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    // reveal-group: the container owns the section entrances - each direct child
    // (header + at-a-glance card + accordion groups) rises in with the capped
    // stagger when a place opens. Section components add no entrance of their own.
    <div className="place-detail reveal-group">
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button
            type="button"
            className="back-button"
            onClick={closeDetail}
            aria-label="Back"
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          <div className="place-detail-title-text">
            <h2 className="place-detail-name">
              {place.name} <span className="place-flag">{countryFlag(place.country)}</span>
            </h2>
            <p className="place-detail-sub">
              {isHome ? 'Your starting point' : `${formatDistance(scored.distanceKm, system)} away`}
              {driveText && ` · ${driveText}`} · best on {dayLabel(scored.best.date)}
              {elevationText && ` · ${elevationText}`}
            </p>
          </div>
        </div>

        {!isHome && (
          <div className="place-detail-actions">
            <button
              type="button"
              className={`trip-toggle${inTrip ? ' is-in-trip' : ''}`}
              onClick={toggleTrip}
            >
              <Route size={15} strokeWidth={2} aria-hidden />
              {inTrip ? 'In trip' : 'Add to trip'}
            </button>
            <button
              type="button"
              className={`pin-toggle pin-toggle-detail${isPinned ? ' is-pinned' : ''}`}
              onClick={togglePin}
            >
              <Star size={15} strokeWidth={2} fill={isPinned ? 'currentColor' : 'none'} aria-hidden />
              {isPinned ? 'Watching' : 'Watch'}
            </button>
            {/* Renders only while part of the picked span is still past the
                forecast horizon - see WatchDatesButton. */}
            <WatchDatesButton place={place} range={travel.range} />
            <SharePlaceButton place={place} />
          </div>
        )}
      </header>

      {place.airport && (
        <div className="airport-info">
          <div className="airport-codes">
            {place.airport.iata && <span className="airport-code">{place.airport.iata}</span>}
            {place.airport.icao && (
              <span className="airport-code airport-code-secondary">{place.airport.icao}</span>
            )}
            {place.airport.municipality && (
              <span className="airport-serves">Serves {place.airport.municipality}</span>
            )}
          </div>
          {(place.airport.runways || place.airport.longestRunwayM) && (
            <p className="airport-facts">
              {place.airport.runways
                ? `${place.airport.runways} runway${place.airport.runways > 1 ? 's' : ''}`
                : ''}
              {place.airport.runways && place.airport.longestRunwayM ? ' · ' : ''}
              {place.airport.longestRunwayM
                ? `longest ${formatElevation(place.airport.longestRunwayM, system)}`
                : ''}
            </p>
          )}
          {(place.airport.home || place.airport.wiki) && (
            <div className="airport-links">
              {place.airport.home && (
                <a
                  className="airport-link"
                  href={place.airport.home}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Official site ↗
                </a>
              )}
              {place.airport.wiki && (
                <a
                  className="airport-link"
                  href={place.airport.wiki}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Wikipedia ↗
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* At-a-glance decision card - always visible, never collapses. The verdict
          banner tints itself with the SELECTED day's score, so score + word + tint
          move together with the day strip; ink text stays for contrast. */}
      <div className="place-glance">
        <div
          className="place-glance-verdict"
          style={{ '--score': scoreColor(day.score) } as CSSProperties}
        >
          <span className="place-glance-score">{day.score}</span>
          <span className="place-glance-verdict-label">
            <span className="place-glance-word">{scoreWord(day.score)}</span>
            <span className="place-glance-cap">sun score</span>
          </span>
        </div>

        <div
          className="day-strip"
          role="tablist"
          aria-label="Forecast days"
          ref={dayStripRef}
          onKeyDown={onDayStripKeyDown}
        >
          {scored.days.map((d) => (
            <DayChip
              key={d.date}
              day={d}
              unit={unit}
              isActive={d.date === day.date}
              isInWindow={windowDates.has(d.date)}
              onClick={() => setActiveDate(d.date)}
            />
          ))}
        </div>

        <div className="place-glance-headline">
          <span className="day-stats-icon" aria-hidden>
            <WeatherGlyph size={20} strokeWidth={2} color={weatherColor} />
          </span>
          <span>
            {weatherLabel} · {dayLabel(day.date)}
          </span>
        </div>

        <dl className="place-glance-stats">
          <div>
            <dt>Sunshine</dt>
            <dd>{formatSunHours(day.sunshineDuration)}</dd>
          </div>
          <div>
            <dt>Temperature</dt>
            <dd>
              {formatTempBare(day.tempMin, unit)} – {formatTemp(day.tempMax, unit)}
            </dd>
          </div>
          <div>
            <dt>Rain chance</dt>
            <dd>{Math.round(day.precipProbMax)}%</dd>
          </div>
        </dl>

        <BestWindowChip
          forecast={extended.forecast}
          onSelectDay={(d) => {
            // The window can slide past the 7-day strip; only select real chips.
            if (scored.days.some((x) => x.date === d)) setActiveDate(d);
          }}
        />
      </div>

      <OutlookStrip
        forecast={extended.forecast}
        afterDate={scored.days[scored.days.length - 1]?.date}
      />

      <DetailSection icon={Clock} label="Hour by hour" defaultOpen>
        {insight.isLoadingHours ? (
          <p className="sun-timeline-note">Loading hour-by-hour…</p>
        ) : hours.length > 0 ? (
          <SunTimeline hours={hours} />
        ) : (
          <p className="sun-timeline-note">
            {insight.isHoursError
              ? 'Hour-by-hour forecast is unavailable right now - try again shortly.'
              : 'No hourly forecast for this day.'}
          </p>
        )}
        <div className="day-conditions">
          <NightSkyNote hoursByDate={insight.hoursByDate} date={day.date} coords={place} />
          <SnowNote days={extended.forecast?.days ?? []} place={place} activeDate={day.date} />
          {day.apparentTempMin !== undefined && day.apparentTempMin >= WARM_NIGHT_MIN_C && (
            <p className="inset-note">
              <Thermometer size={16} strokeWidth={2} aria-hidden />
              Warm night · low feels like {formatTemp(day.apparentTempMin, unit)}
            </p>
          )}
        </div>
        <dl className="day-stats-grid">
          <div>
            <dt>Cloud cover</dt>
            <dd>{Math.round(day.cloudCoverMean)}%</dd>
          </div>
          {day.daylightDuration > 0 && (
            <div>
              <dt>Daylight</dt>
              <dd>{formatSunHours(day.daylightDuration)}</dd>
            </div>
          )}
          {day.apparentTempMax !== undefined && (
            <div>
              <dt>Feels like</dt>
              <dd>{formatTemp(day.apparentTempMax, unit)}</dd>
            </div>
          )}
          {day.uvIndexMax !== undefined && (
            <div>
              <dt>UV index</dt>
              <dd>
                {Math.round(day.uvIndexMax)} · {uvBand(day.uvIndexMax)}
              </dd>
            </div>
          )}
          {day.windMax !== undefined && (
            <div>
              <dt>Wind</dt>
              <dd>{formatWind(day.windMax, system)}</dd>
            </div>
          )}
        </dl>
      </DetailSection>

      <DetailSection icon={Gauge} label="Why this score">
        <ScoreBreakdown day={day} />
      </DetailSection>

      <DetailSection icon={CloudSun} label="Sea, air & sky">
        <SeaConditions place={place} activeDate={day.date} unit={unit} system={system} />
        <AirQualityNote coords={place} activeDate={day.date} windowDates={travel.dates} />
        <AnomalyNote coords={place} date={day.date} forecastTmax={day.tempMax} />
        {!isHome && <CalendarNote place={place} activeDate={day.date} range={travel.range} />}
        <ConsensusBlock consensus={consensus} isLoading={insight.isLoadingConsensus} />
      </DetailSection>

      <DetailSection icon={Compass} label="About this place">
        <AboutPlace place={place} />
        {place.kind !== 'airport' && <NearbyPoi coords={place} />}
        <ClimateProfile coords={place} />
      </DetailSection>

      {!isHome && (
        <DetailSection icon={Luggage} label="Getting there & staying">
          <PracticalInfo place={place} timezone={extended.forecast?.timezone} />
          <FlightLinks place={place} range={travel.range} />
          <StayLinks
            placeName={place.name}
            countryName={countryDisplayName(place)}
            range={travel.range}
            currency={currency}
          />
          <div className="detail-actions">
            <a
              className="directions-link"
              href={directionsUrl(place.lat, place.lon)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation size={15} aria-hidden /> Directions
            </a>
            <button type="button" className="detail-action-secondary" onClick={startFromHere}>
              <MapPin size={15} aria-hidden /> Start from here
            </button>
          </div>
        </DetailSection>
      )}
    </div>
  );
}
