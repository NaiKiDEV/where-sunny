import { useRef, useState, type KeyboardEvent } from 'react';
import {
  Check,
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
import { outlookDays } from '../../core/outlook/outlook';
import { explainScore } from '../../core/scoring/explain';
import { useDestinationGuide } from '../../hooks/useDestinationGuide';
import { useDriveRoute } from '../../hooks/useDriveRoute';
import { useMarine } from '../../hooks/useMarine';
import { useNearbyPoi } from '../../hooks/useNearbyPoi';
import { usePlaceForecast } from '../../hooks/usePlaceForecast';
import { usePlaceInsight } from '../../hooks/usePlaceInsight';
import { useTravelDates } from '../../hooks/useTravelDates';
import {
  countryDisplayName,
  countryFlag,
  dayLabel,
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
import { scoreWord } from '../../lib/scoreLabel';
import { weatherVisual } from '../../lib/weatherIcon';
import { useAppStore } from '../../state/store';
import { FlightLinks } from '../flights/FlightLinks';
import { ButtonGhost } from '../ui/ButtonGhost';
import { ButtonPrimary } from '../ui/ButtonPrimary';
import { DayCell } from '../ui/DayCell';
import { InsetNote } from '../ui/InsetNote';
import { ScoreSeal } from '../ui/ScoreSeal';
import { StatPair } from '../ui/StatPair';
import { AboutPlace } from './AboutPlace';
import { AirQualityNote } from './AirQualityNote';
import { AnomalyNote } from './AnomalyNote';
import { BestWindowChip } from './BestWindowChip';
import { CalendarNote } from './CalendarNote';
import { ClimateProfile } from './ClimateProfile';
import { ConsensusBlock, levelLabel } from './ConsensusBlock';
import { DetailSection } from './DetailSection';
import { NearbyPoi } from './NearbyPoi';
import { NightSkyNote } from './NightSkyNote';
import { PracticalInfo } from './PracticalInfo';
import { ScoreBreakdown } from './ScoreBreakdown';
import { SCORE_PART_META } from './scoreParts';
import { SeaConditions } from './SeaConditions';
import { SharePlaceButton } from './SharePlaceButton';
import { SnowNote } from './SnowNote';
import { StayLinks } from './StayLinks';
import { SunTimeline } from './SunTimeline';
import { WatchDatesButton } from './WatchDatesButton';

/**
 * Cuts a real string down to a one-line disclosure preview rather than
 * letting it wrap - breaks on a word boundary and marks the cut with an
 * ellipsis so it never reads as the whole sentence.
 */
function truncatePreview(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  return `${cut.slice(0, lastSpace > 0 ? lastSpace : maxLength)}…`;
}

/** Static - it names what's structurally inside "Getting there & staying" for
 *  every place, not a per-place figure, so unlike the other three previews it
 *  needs no real-time data to stay honest. */
const LOGISTICS_PREVIEW = 'Local time, sockets, visa · flight and stay links';

/**
 * Feels-like overnight low at which a night stops being restful without air
 * conditioning - the classic Mediterranean-August trip-killer, and the one
 * number a sunshine score cannot express. Below it the line stays silent.
 */
const WARM_NIGHT_MIN_C = 22;

/**
 * Accessible name for one day cell in the merged 16-day strip - weekday,
 * weather, temperature and score spelled out, since the visible chip only
 * shows the bar's colour and a bare temperature. `lowerConfidence` marks the
 * days-8-16 tail so a screen-reader user gets the same honesty a sighted user
 * reads off the dashed border.
 */
function dayCellAriaLabel(day: ScoredDay, unit: TempUnit, lowerConfidence = false): string {
  const base = `${shortDayLabel(day.date)}, ${describeWeather(day.weatherCode)}, ${formatTemp(day.tempMax, unit)}, sun score ${day.score}`;
  return lowerConfidence ? `${base}, lower confidence` : base;
}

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

  // Days 8-16 of the merged strip (B8 "one continuous scale"): the same score
  // model as the interactive week, scored from the forecast usePlaceForecast
  // already fetches for the outlook/practical-info/snow sections. Empty until
  // that extra fetch resolves - bonus-tier, so it just appears (DESIGN-LANGUAGE
  // §8), never a loading placeholder.
  const outlookTail = extended.forecast
    ? outlookDays(extended.forecast.days, scored.days[scored.days.length - 1]?.date, comfort)
    : [];

  const { place } = scored;
  const terrain = terrainOf(place.elevation);
  const elevationText =
    place.elevation === undefined
      ? null
      : `${isNotableTerrain(terrain) ? `${TERRAIN_LABEL[terrain]} · ` : ''}${formatElevation(place.elevation, system)}`;
  const isHome = place.kind === 'home';
  const pinKey = place.kind === 'pin' ? place.key : `p:${place.key}`;
  const isPinned = pinned.some((p) => p.key === pinKey);

  // Same coastal query SeaConditions runs below (shared react-query cache, so
  // this never costs a second request) - the glance row wants just today's
  // headline temperature, the accordion still owns the full forecast + tides.
  const { days: seaDays } = useMarine(isHome ? null : place);
  const activeSeaTemp =
    (seaDays?.find((d) => d.date === day.date && d.seaTempMax !== null) ??
      seaDays?.find((d) => d.seaTempMax !== null))?.seaTempMax ?? null;

  // Same guide + nearby-POI queries AboutPlace and NearbyPoi make themselves
  // below (identical query keys - see useDestinationGuide/useNearbyPoi - so
  // this shares their cache rather than firing a second fetch); read here
  // too so the "About this place" disclosure row can preview real content
  // while the section is still collapsed.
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

  // Collapsed-state previews for the four DetailSection groups below (v2
  // Disclosure Row's "Preview" node) - a one-line hint at what each group
  // holds, built only from data already fetched here. A group with nothing
  // real to show (no sea/consensus reading, no guide or nearby POI) simply
  // gets no preview rather than an invented one.
  const scoreBreakdown = explainScore(day, comfort);
  const scorePreview = scoreBreakdown.parts
    .slice()
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
    .slice(0, 3)
    .map((part) => `${SCORE_PART_META[part.id].label} ${part.points > 0 ? '+' : ''}${part.points}`)
    .join(' · ');
  const seaAirSkyPreview =
    [
      activeSeaTemp !== null ? `${formatTemp(activeSeaTemp, unit)} water` : null,
      consensus && consensus.scores.length >= 2 ? levelLabel(consensus) : null,
    ]
      .filter((part): part is string => part !== null)
      .join(' · ') || undefined;
  const aboutPreview =
    [
      aboutGuide ? truncatePreview(aboutGuide.extract, 60) : null,
      nearbyPoi.length > 0 ? `${nearbyPoi.length} ${nearbyPoi.length === 1 ? 'place' : 'places'} nearby` : null,
    ]
      .filter((part): part is string => part !== null)
      .join(' · ') || undefined;

  return (
    // reveal-group: the container owns the section entrances - each direct child
    // (header + verdict + accordion groups) rises in with the capped stagger
    // when a place opens. Section components add no entrance of their own.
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

          {/* The compact-header echo of the score (DESIGN-LANGUAGE-adjacent v2
              node zzgRa "CH Score"): the full-size ScoreSeal below lives in
              .place-verdict and scrolls away, so this is what keeps the score
              on screen once the user scrolls into the collapsible sections.
              A flat accent rather than a per-band fill - it never sits on a
              score-coloured tile, so there is no ink-on-fill contrast to
              solve (unlike ScoreSeal, see scoreColor.ts / ScoreSeal.tsx). */}
          <span
            className="place-detail-score"
            role="img"
            aria-label={`Sun score ${Math.round(day.score)}, ${scoreWord(day.score)}`}
          >
            {Math.round(day.score)}
          </span>

          {!isHome && (
            <div className="place-detail-actions">
              <button
                type="button"
                className={`pin-toggle${isPinned ? ' is-pinned' : ''}`}
                aria-pressed={isPinned}
                aria-label={isPinned ? 'Stop watching this place' : 'Watch this place'}
                onClick={togglePin}
              >
                <Star size={18} strokeWidth={2} fill={isPinned ? 'currentColor' : 'none'} aria-hidden />
              </button>
              <SharePlaceButton place={place} />
            </div>
          )}
        </div>

        {/* Renders only while part of the picked span is still past the
            forecast horizon - see WatchDatesButton. Wrapper collapses via
            :empty when the button itself renders nothing. */}
        {!isHome && (
          <div className="watch-dates-row">
            <WatchDatesButton place={place} range={travel.range} />
          </div>
        )}
      </header>

      {/* Verdict: the score seal plus a plain one-line reason for the SELECTED
          day, so the seal's tint and the sentence always describe the same day
          as the strip below. */}
      <div className="place-verdict">
        <ScoreSeal score={day.score} />
        <p className="place-verdict-line">
          <span className="day-stats-icon" aria-hidden>
            <WeatherGlyph size={20} strokeWidth={2} color={weatherColor} />
          </span>
          {weatherLabel} · {dayLabel(day.date)}
        </p>
      </div>

      {/* Below the verdict, not between it and the header: design node QSDA5
          draws nav + title + verdict as ONE "Detail Hero" frame carrying one
          continuous warm wash, and B8 files this block under "conditional,
          shown in place" rather than inside that hero. Rendered above it, the
          card split the wash in two and every attempt to close that seam had
          to special-case the sibling order. */}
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

      {/* Merged 16-day scale (B8 "one continuous scale") - the old 7-day chip
          row and the separate beyond-a-week OutlookStrip are now one strip.
          Days 1-7 (scored.days) are real tabs: selecting one drives every
          dated section below. Days 8-16 (outlookTail) are the same score
          model but cannot drive anything - Hour by hour, sea/air/consensus
          and the glance grid have no data out there - so they render as
          disabled, dashed, non-tab cells rather than pretend to be selectable
          (see PlaceDetail's file header note and DESIGN-LANGUAGE §7.1). */}
      <div className="day-strip-wrap">
        <div className="day-strip-label-row">
          <span className="day-strip-label">Next 16 days</span>
          <span className="day-strip-hint">tap a day</span>
        </div>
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
      </div>

      <BestWindowChip
        forecast={extended.forecast}
        onSelectDay={(d) => {
          // The window can slide past the 7-day strip; only select real chips.
          if (scored.days.some((x) => x.date === d)) setActiveDate(d);
        }}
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
            <InsetNote icon={Thermometer}>
              Warm night · low feels like {formatTemp(day.apparentTempMin, unit)}
            </InsetNote>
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

      <div className="glance-grid-wrap">
        <div className="glance-grid">
          <StatPair label="Sunshine" value={formatSunHours(day.sunshineDuration)} />
          <StatPair label="Rain chance" value={`${Math.round(day.precipProbMax)}%`} />
          {day.apparentTempMax !== undefined && (
            <StatPair label="Feels like" value={formatTemp(day.apparentTempMax, unit)} />
          )}
          {day.uvIndexMax !== undefined && (
            <StatPair
              label="UV index"
              value={`${Math.round(day.uvIndexMax)} · ${uvBand(day.uvIndexMax)}`}
            />
          )}
          {day.windMax !== undefined && (
            <StatPair label="Wind" value={formatWind(day.windMax, system)} />
          )}
          {activeSeaTemp !== null && (
            <StatPair label="Sea" value={formatTemp(activeSeaTemp, unit)} />
          )}
        </div>
      </div>

      {/* The "More" list: several DetailSections read as one bordered card with
          hairline dividers (detail-section.css) - Hour by hour stays outside it
          as the one section that opens by default. */}
      <div className="detail-section-list">
        <DetailSection icon={Gauge} label="Why this score" preview={scorePreview}>
          <ScoreBreakdown day={day} />
        </DetailSection>

        <DetailSection icon={CloudSun} label="Sea, air & sky" preview={seaAirSkyPreview}>
          <SeaConditions place={place} activeDate={day.date} unit={unit} system={system} />
          <AirQualityNote coords={place} activeDate={day.date} windowDates={travel.dates} />
          <AnomalyNote coords={place} date={day.date} forecastTmax={day.tempMax} />
          {!isHome && <CalendarNote place={place} activeDate={day.date} range={travel.range} />}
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
              countryName={countryDisplayName(place)}
              range={travel.range}
              currency={currency}
            />
            <a
              className="detail-directions button-ghost touch-target"
              href={directionsUrl(place.lat, place.lon)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation className="button-ghost-icon" size={18} strokeWidth={2} aria-hidden />
              <span className="button-ghost-label">Directions</span>
            </a>
          </DetailSection>
        )}
      </div>

      {/* Anchored near the thumb: the one action worth a full-width CTA, plus
          the quieter "start from here" beneath it. Hidden entirely for home -
          you cannot add home to a trip or start a trip from home. */}
      {!isHome && (
        <div className="detail-action-bar">
          <ButtonPrimary
            icon={inTrip ? Check : Route}
            label={inTrip ? 'Added to trip' : 'Add to trip'}
            onClick={toggleTrip}
            fullWidth
          />
          <ButtonGhost icon={MapPin} label="Start from here" onClick={startFromHere} />
        </div>
      )}
    </div>
  );
}
