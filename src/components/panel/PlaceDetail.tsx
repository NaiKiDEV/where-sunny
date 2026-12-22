import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  Check,
  Clock,
  CloudSun,
  Compass,
  Gauge,
  Luggage,
  MapPin,
  Navigation,
  Route,
  Thermometer,
} from 'lucide-react';
import type { ScoredPlace } from '../../core/types';
import { outlookDays } from '../../core/outlook/outlook';
import { useActiveTrip } from '../../hooks/useActiveTrip';
import { useDestinationGuide } from '../../hooks/useDestinationGuide';
import { useDriveRoute } from '../../hooks/useDriveRoute';
import { useMarine } from '../../hooks/useMarine';
import { useNearbyPoi } from '../../hooks/useNearbyPoi';
import { usePlaceForecast } from '../../hooks/usePlaceForecast';
import { usePlaceInsight } from '../../hooks/usePlaceInsight';
import { useTravelDates } from '../../hooks/useTravelDates';
import {
  countryDisplayName,
  directionsUrl,
  formatElevation,
  formatTemp,
  formatTempBare,
  formatWeekendDate,
  shortDayLabel,
} from '../../lib/format';
import { scoreWord } from '../../lib/scoreLabel';
import { sunTimesLine, verdictLine } from '../../lib/verdict';
import { useAppStore } from '../../state/store';
import { FlightLinks } from '../flights/FlightLinks';
import { PanelFooter } from '../ui/PanelFooter';
import { Scrollbar } from '../ui/Scrollbar';
import { ButtonGhost } from '../ui/ButtonGhost';
import { ButtonPrimary } from '../ui/ButtonPrimary';
import { DayCell } from '../ui/DayCell';
import { InsetNote } from '../ui/InsetNote';
import { StatPair } from '../ui/StatPair';
import { AboutPlace } from './AboutPlace';
import { AirQualityNote } from './AirQualityNote';
import { AnomalyNote } from './AnomalyNote';
import { BestWindowChip } from './BestWindowChip';
import { CalendarNote } from './CalendarNote';
import { ClimateProfile } from './ClimateProfile';
import { ConsensusBlock } from './ConsensusBlock';
import { DetailHero } from './DetailHero';
import { DetailSection } from './DetailSection';
import { NearbyPoi } from './NearbyPoi';
import { NightSkyNote } from './NightSkyNote';
import {
  buildAboutPreview,
  buildElevationText,
  buildGlanceStats,
  buildScorePreview,
  buildSeaAirSkyPreview,
  dayCellAriaLabel,
  driveTimeText,
  inPairs,
  pickSeaTemp,
  placeMetaLine,
} from './placeDetailModel';
import { PracticalInfo } from './PracticalInfo';
import { ScoreBreakdown } from './ScoreBreakdown';
import { SeaConditions } from './SeaConditions';
import { SharePlaceButton } from './SharePlaceButton';
import { SnowNote } from './SnowNote';
import { StayLinks } from './StayLinks';
import { SunTimeline } from './SunTimeline';
import { WatchDatesButton } from './WatchDatesButton';

const LOGISTICS_PREVIEW = 'Local time, sockets, visa · flight and stay links';

const WARM_NIGHT_MIN_C = 22;

export function PlaceDetail({ scored }: { scored: ScoredPlace }) {
  const closeDetail = useAppStore((s) => s.closeDetail);
  const setOrigin = useAppStore((s) => s.setOrigin);
  const origin = useAppStore((s) => s.origin);
  const unit = useAppStore((s) => s.unit);
  const system = useAppStore((s) => s.unitSystem);
  const currency = useAppStore((s) => s.currency);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const comfort = useAppStore((s) => s.comfort);
  const pinned = useAppStore((s) => s.pinned);
  const addPin = useAppStore((s) => s.addPin);
  const removePin = useAppStore((s) => s.removePin);
  const addToTrip = useAppStore((s) => s.addToTrip);
  const removeFromTrip = useAppStore((s) => s.removeFromTrip);

  const [activeDate, setActiveDate] = useState(scored.best.date);
  const dayStripRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = dayStripRef.current?.parentElement;
    const cell = dayStripRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !cell) return;
    const cellRight = cell.getBoundingClientRect().right - strip.getBoundingClientRect().left;
    if (cellRight > strip.clientWidth) {
      strip.scrollLeft = cellRight - (strip.clientWidth + cell.offsetWidth) / 2;
    }
  }, []);
  const day = scored.days.find((d) => d.date === activeDate) ?? scored.best;
  const travel = useTravelDates(timeWindow);
  const windowDates = new Set(travel.dates);

  const insight = usePlaceInsight(scored.place);
  const extended = usePlaceForecast(scored.place);
  const consensus = insight.consensusByDate.get(day.date);
  const hours = insight.hoursByDate.get(day.date) ?? [];

  const outlookTail = extended.forecast
    ? outlookDays(extended.forecast.days, scored.days[scored.days.length - 1]?.date, comfort)
    : [];

  const extendedDay = extended.forecast?.days.find((d) => d.date === day.date) ?? null;

  const { place } = scored;
  const elevationText = buildElevationText(place, system);
  const isHome = place.kind === 'home';
  const pinKey = place.kind === 'pin' ? place.key : `p:${place.key}`;
  const isPinned = pinned.some((p) => p.key === pinKey);
  const countryName = countryDisplayName(place);

  const { days: seaDays } = useMarine(isHome ? null : place);
  const activeSeaTemp = pickSeaTemp(seaDays, day.date);

  const isAirport = place.kind === 'airport';
  const { guide: aboutGuide } = useDestinationGuide(isAirport ? null : place);
  const { poi: nearbyPoi } = useNearbyPoi(isAirport ? null : place);

  const { route: driveRoute } = useDriveRoute(
    !isHome && origin
      ? [
          { lat: origin.lat, lon: origin.lon },
          { lat: place.lat, lon: place.lon },
        ]
      : null,
  );
  const driveText = driveTimeText(driveRoute?.totalMinutes);

  const metaLine = placeMetaLine({
    scored,
    isHome,
    system,
    driveText,
    elevationText,
    countryName,
  });

  const togglePin = () => {
    if (isPinned) {
      removePin(pinKey);
    } else {
      addPin({ ...place, kind: 'pin', key: pinKey });
    }
  };

  const activeTrip = useActiveTrip();
  const inTrip = activeTrip?.stops.some((s) => s.placeKey === place.key) ?? false;
  const toggleTrip = () => (inTrip ? removeFromTrip(place.key) : addToTrip(place));

  const startFromHere = () => setOrigin({ lat: place.lat, lon: place.lon, label: place.name });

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

  const glanceStats = buildGlanceStats({ day, seaTemp: activeSeaTemp, unit, system });
  const scorePreview = buildScorePreview(day, comfort);
  const seaAirSkyPreview = buildSeaAirSkyPreview(activeSeaTemp, consensus, unit);
  const aboutPreview = buildAboutPreview(aboutGuide, nearbyPoi);

  return (
    <div className="place-detail reveal-group">
      <DetailHero
        name={place.name}
        meta={metaLine}
        day={day}
        verdict={verdictLine(day)}
        sunTimes={extendedDay ? sunTimesLine(extendedDay) : null}
        compactSub={`${formatWeekendDate(day.date)} · ${scoreWord(day.score).toLowerCase()}`}
        onBack={closeDetail}
        showActions={!isHome}
        isWatched={isPinned}
        onToggleWatch={togglePin}
        share={<SharePlaceButton place={place} />}
      />

      {!isHome && (
        <div className="watch-dates-row">
          <WatchDatesButton place={place} range={travel.range} />
        </div>
      )}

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

      <div className="day-strip-wrap">
        <span className="day-strip-label">Next 16 days</span>
        <div className="day-strip">
          <div
            className="day-strip-tabs"
            role="tablist"
            aria-label="Forecast days"
            ref={dayStripRef}
            onKeyDown={onDayStripKeyDown}
          >
            {scored.days.map((d) => (
              <DayCell
                key={d.date}
                role="tab"
                day={shortDayLabel(d.date)}
                score={d.score}
                temp={formatTempBare(d.tempMax, unit)}
                selected={d.date === day.date}
                isInWindow={windowDates.has(d.date)}
                tabIndex={d.date === day.date ? 0 : -1}
                ariaLabel={dayCellAriaLabel(d, unit)}
                onClick={() => setActiveDate(d.date)}
              />
            ))}
          </div>
          {outlookTail.length > 0 && (
            <div
              className="day-strip-outlook"
              role="group"
              aria-label="Extended outlook, lower confidence"
            >
              {outlookTail.map((d) => (
                <DayCell
                  key={d.date}
                  day={shortDayLabel(d.date)}
                  score={d.score}
                  temp={formatTempBare(d.tempMax, unit)}
                  isInWindow={windowDates.has(d.date)}
                  disabled
                  ariaLabel={dayCellAriaLabel(d, unit, true)}
                />
              ))}
            </div>
          )}
        </div>
        <Scrollbar axis="x" />
      </div>

      <BestWindowChip
        forecast={extended.forecast}
        onSelectDay={(d) => {
          if (scored.days.some((x) => x.date === d)) setActiveDate(d);
        }}
      />

      <DetailSection icon={Clock} label="Hour by hour" defaultOpen>
        {insight.isLoadingHours ? (
          <p className="sun-timeline-note">Loading hourly forecast...</p>
        ) : hours.length > 0 ? (
          <SunTimeline hours={hours} />
        ) : (
          <p className="sun-timeline-note">
            {insight.isHoursError
              ? 'Hourly forecast unavailable. Try again shortly.'
              : 'No hourly forecast for this day.'}
          </p>
        )}
        <div className="day-conditions">
          <NightSkyNote hoursByDate={insight.hoursByDate} date={day.date} coords={place} />
          <SnowNote days={extended.forecast?.days ?? []} place={place} activeDate={day.date} />
          {day.apparentTempMin !== undefined && day.apparentTempMin >= WARM_NIGHT_MIN_C && (
            <InsetNote icon={Thermometer}>
              Warm night · low feels like {formatTemp(day.apparentTempMin, unit)}
            </InsetNote>
          )}
        </div>
      </DetailSection>

      <div className="glance-grid-wrap">
        {inPairs(glanceStats).map((row) => (
          <div className="glance-row" key={row[0].label}>
            {row.map((stat) => (
              <StatPair key={stat.label} label={stat.label} value={stat.value} />
            ))}
          </div>
        ))}
      </div>

      <div className="detail-section-list">
        <DetailSection icon={Gauge} label="Why this score" preview={scorePreview}>
          <ScoreBreakdown day={day} />
        </DetailSection>

        <DetailSection icon={CloudSun} label="Sea, air & sky" preview={seaAirSkyPreview}>
          <div className="divided-list">
            <SeaConditions place={place} activeDate={day.date} unit={unit} system={system} />
            <AirQualityNote coords={place} activeDate={day.date} windowDates={travel.dates} />
            <AnomalyNote coords={place} date={day.date} forecastTmax={day.tempMax} />
            {!isHome && <CalendarNote place={place} range={travel.range} />}
          </div>
          <ConsensusBlock consensus={consensus} isLoading={insight.isLoadingConsensus} />
        </DetailSection>

        <DetailSection icon={Compass} label={`About ${place.name}`} preview={aboutPreview}>
          <AboutPlace place={place} />
          {place.kind !== 'airport' && <NearbyPoi coords={place} />}
          <ClimateProfile coords={place} />
        </DetailSection>

        {!isHome && (
          <DetailSection icon={Luggage} label="Getting there & staying" preview={LOGISTICS_PREVIEW}>
            <PracticalInfo place={place} timezone={extended.forecast?.timezone} />
            <FlightLinks place={place} range={travel.range} />
            <StayLinks
              placeName={place.name}
              countryName={countryName}
              range={travel.range}
              currency={currency}
            />
            <ButtonGhost icon={MapPin} label="Start from here" onClick={startFromHere} fullWidth />
          </DetailSection>
        )}
      </div>

      {!isHome && (
        <PanelFooter>
          {inTrip ? (
            <ButtonGhost icon={Check} label="Added to trip" onClick={toggleTrip} />
          ) : (
            <ButtonPrimary icon={Route} label="Add to trip" onClick={toggleTrip} />
          )}
          <a
            className="button-ghost touch-target"
            href={directionsUrl(place.lat, place.lon)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Navigation className="button-ghost-icon" size={18} strokeWidth={2} aria-hidden />
            <span className="button-ghost-label">Directions</span>
          </a>
        </PanelFooter>
      )}
    </div>
  );
}
