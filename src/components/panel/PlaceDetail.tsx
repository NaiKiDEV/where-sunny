import { useRef, useState, type KeyboardEvent } from 'react';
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
  dayLabel,
  describeWeather,
  directionsUrl,
  formatDistance,
  formatDriveTime,
  formatElevation,
  formatSunHours,
  formatTemp,
  formatTempBare,
  formatWeekendDate,
  formatWind,
  shortDayLabel,
  type TempUnit,
  uvBand,
} from '../../lib/format';
import { scoreWord } from '../../lib/scoreLabel';
import { sunTimesLine, verdictLine } from '../../lib/verdict';
import { useAppStore } from '../../state/store';
import { FlightLinks } from '../flights/FlightLinks';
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
import { ConsensusBlock, levelLabel } from './ConsensusBlock';
import { DetailHero } from './DetailHero';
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
interface GlanceStat {
  label: string;
  value: string;
}

/**
 * Two per row - the shape design node Nkzc0 draws as three "Glance Row" frames
 * of two Stat Pairs each.
 *
 * The rows are real elements rather than a six-cell grid because the divider
 * belongs to the row: painted on the cells instead, the column gap punches a
 * hole through the middle of every rule and the list reads as broken. It also
 * means an odd trailing stat (sea and wind are both conditional) sits in the
 * left column under a full-width rule, rather than stretched across.
 */
function inPairs(stats: readonly GlanceStat[]): GlanceStat[][] {
  const rows: GlanceStat[][] = [];
  for (let i = 0; i < stats.length; i += 2) rows.push(stats.slice(i, i + 2));
  return rows;
}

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

  // Sun times ride on PLACE_DAILY_VARS only - the bulk request that ranked
  // this place leaves them off - so the hero's sub-line reads from the extra
  // fetch above, not from `day`. Bonus-tier like the outlook tail: it simply
  // appears once that resolves (DESIGN-LANGUAGE §8), never a placeholder.
  const extendedDay = extended.forecast?.days.find((d) => d.date === day.date) ?? null;

  const { place } = scored;
  const terrain = terrainOf(place.elevation);
  const elevationText =
    place.elevation === undefined
      ? null
      : `${isNotableTerrain(terrain) ? `${TERRAIN_LABEL[terrain]} · ` : ''}${formatElevation(place.elevation, system)}`;
  const isHome = place.kind === 'home';
  const pinKey = place.kind === 'pin' ? place.key : `p:${place.key}`;
  const isPinned = pinned.some((p) => p.key === pinKey);
  const countryName = countryDisplayName(place);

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

  // B8's always-visible set for the hero's meta line: distance, drive time,
  // best day, elevation and terrain. The country closes it (design node
  // y4FO7g ends "…, Spain"); the two-letter code beside the name is the
  // glanceable form, this is the readable one.
  const metaLine = [
    isHome ? 'Your starting point' : `${formatDistance(scored.distanceKm, system)} away`,
    driveText,
    `best on ${dayLabel(scored.best.date)}`,
    elevationText,
    countryName,
  ]
    .filter((part): part is string => Boolean(part))
    .join(' · ');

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
  // Node Nkzc0's six stats in the design's own order. Built as one list so the
  // conditional ones simply drop out and the pairing below re-flows, instead of
  // leaving a hole where a missing reading used to sit.
  const glanceStats: GlanceStat[] = [
    { label: 'Sunshine', value: formatSunHours(day.sunshineDuration) },
    { label: 'Rain chance', value: `${Math.round(day.precipProbMax)}%` },
    day.apparentTempMax === undefined
      ? null
      : { label: 'Feels like', value: formatTemp(day.apparentTempMax, unit) },
    day.uvIndexMax === undefined
      ? null
      : {
          label: 'UV index',
          value: `${Math.round(day.uvIndexMax)} · ${uvBand(day.uvIndexMax)}`,
        },
    day.windMax === undefined ? null : { label: 'Wind', value: formatWind(day.windMax, system) },
    activeSeaTemp === null ? null : { label: 'Sea', value: formatTemp(activeSeaTemp, unit) },
  ].filter((stat): stat is GlanceStat => stat !== null);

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
      <DetailHero
        name={place.name}
        countryCode={place.country || undefined}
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

      {/* Renders only while part of the picked span is still past the forecast
          horizon - see WatchDatesButton. Collapses via :empty when the button
          itself renders nothing. */}
      {!isHome && (
        <div className="watch-dates-row">
          <WatchDatesButton place={place} range={travel.range} />
        </div>
      )}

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
      </DetailSection>

      {/* Design node Nkzc0 "At A Glance" - the screen's ONE stat grid. An
          identical dl used to sit inside Hour by hour above, repeating feels
          like, UV and wind two rows apart; the design draws no grid there at
          all. Cloud cover and daylight, the only two facts that block held
          alone, are stated by "Why this score" ("8% cloud cover", "13 h of
          15 h daylight" - the design's own Part Detail lines). */}
      <div className="glance-grid-wrap">
        {inPairs(glanceStats).map((row) => (
          <div className="glance-row" key={row[0].label}>
            {row.map((stat) => (
              <StatPair key={stat.label} label={stat.label} value={stat.value} />
            ))}
          </div>
        ))}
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
          {!isHome && <CalendarNote place={place} range={travel.range} />}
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
            {/* Design node XoBQi "Logistics Actions": a 2-up row closing the
                section, not one content-width link. Directions sits on the
                raised surface and Start from here on the plain one, which is
                what separates the outbound link from the local state change. */}
            <div className="logistics-actions">
              <a
                className="detail-directions button-ghost button-ghost--raised touch-target"
                href={directionsUrl(place.lat, place.lon)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Navigation className="button-ghost-icon" size={16} strokeWidth={2} aria-hidden />
                <span className="button-ghost-label">Directions</span>
              </a>
              <ButtonGhost icon={MapPin} label="Start from here" onClick={startFromHere} />
            </div>
          </DetailSection>
        )}
      </div>

      {/* Anchored near the thumb: the one action worth a full-width CTA, and
          beside it the icon-only "start from here" pill the design draws
          (node zzCm3 - 52x48, no label; the labelled twin lives in the
          logistics section above). Hidden entirely for home - you cannot add
          home to a trip or start a trip from home. */}
      {!isHome && (
        <div className="detail-action-bar">
          <ButtonPrimary
            icon={inTrip ? Check : Route}
            label={inTrip ? 'Added to trip' : 'Add to trip'}
            onClick={toggleTrip}
            fullWidth
          />
          <button
            type="button"
            className="detail-start-here"
            onClick={startFromHere}
            aria-label="Start from here"
          >
            <MapPin size={20} strokeWidth={2} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
