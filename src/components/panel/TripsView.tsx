import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Navigation,
  Plus,
  Route,
  Share2,
  Sparkles,
  Sunrise,
  Trash2,
  Waves,
  Wand2,
  X,
} from "lucide-react";
import { haversineKm } from "../../core/geo";
import { buildBookingUrl } from "../../core/lodging/stayLinks";
import type { DriveLeg } from "../../core/routing/osrm";
import { addIsoDays } from "../../core/scoring/window";
import { encodeTrip } from "../../core/trip/share";
import {
  orderedStops,
  stopDay,
  tripDayCount,
  type Trip,
  type TripStop,
} from "../../core/trip/trip";
import type { Place } from "../../core/types";
import { useBannedFilter } from "../../hooks/useBannedFilter";
import { useCountryCalendar } from "../../hooks/useCountryCalendar";
import { useDriveRoute } from "../../hooks/useDriveRoute";
import { useTravelDates } from "../../hooks/useTravelDates";
import { useTripPlan, type StopInsight } from "../../hooks/useTripPlan";
import {
  countryDisplayName,
  countryFlag,
  dayLabel,
  formatDistance,
  formatDriveTime,
  formatTemp,
  formatWeekendDate,
  tripDirectionsUrl,
} from "../../lib/format";
import { scoreColor, scoreTextColor } from "../../lib/scoreColor";
import { weatherVisual } from "../../lib/weatherIcon";
import { useAppStore } from "../../state/store";
import { TerrainTag } from "./TerrainTag";
import { TripSuggestionsView } from "./TripSuggestionsView";

// Only nudge "sunnier on X" when the better day is meaningfully better.
const BETTER_DAY_MARGIN = 12;

function StopMeta({ insight }: { insight: StopInsight }) {
  const unit = useAppStore((s) => s.unit);
  const { plan, sunrise, sunset, seaTempC } = insight;
  const { forecast, best, assignedDate } = plan;
  // Past the end of the scheduled dates every stop clamps to the same last
  // covered day, so this forecast belongs to a different date than the row
  // claims. The day head says so; repeating a stale score here would not.
  if (!forecast || plan.beyondHorizon) return null;
  const { Icon: WeatherGlyph, color } = weatherVisual(forecast.weatherCode);
  const betterElsewhere =
    best &&
    best.date !== assignedDate &&
    best.score - forecast.score >= BETTER_DAY_MARGIN;

  return (
    <span className="trip-stop-meta">
      <span
        className="count-badge"
        style={{
          background: scoreColor(forecast.score),
          color: scoreTextColor(forecast.score),
        }}
      >
        {forecast.score}
      </span>
      <WeatherGlyph size={14} strokeWidth={2} color={color} aria-hidden />
      {sunrise && sunset && (
        <span className="trip-stop-timing">
          <Sunrise size={13} strokeWidth={2} aria-hidden /> {sunrise}–{sunset}
        </span>
      )}
      {seaTempC !== undefined && (
        <span className="trip-stop-sea">
          <Waves size={13} strokeWidth={2} aria-hidden />{" "}
          {formatTemp(seaTempC, unit)}
        </span>
      )}
      {betterElsewhere && (
        <span className="trip-stop-better">sunnier {dayLabel(best!.date)}</span>
      )}
    </span>
  );
}

/**
 * A small "Holiday" flag when the stop's country has a public holiday on the
 * day it's planned for. Reuses useCountryCalendar, which dedupes by country in
 * the TanStack cache, so several stops in one country cost a single fetch.
 */
function StopHolidayFlag({ place, date }: { place: Place; date: string }) {
  const { holidaysByDate } = useCountryCalendar(place);
  if (!date) return null;
  const holidays = holidaysByDate.get(date) ?? [];
  if (holidays.length === 0) return null;
  return (
    <span
      className="trip-stop-holiday"
      title={holidays.map((h) => h.localName).join(", ")}
    >
      <CalendarDays size={13} strokeWidth={2} aria-hidden /> Holiday
    </span>
  );
}

interface DayMove {
  label: string;
  targetDay: number;
  disabled: boolean;
}

/**
 * The between-days control. Targets are absolute, so a move that the core would
 * clamp or re-compact straight back can be disabled up front instead of firing
 * a silent no-op - which is what the old relative "later day" chevron did on
 * every last-day stop.
 */
function DayStepper({
  stop,
  dayCount,
  dayStopCount,
}: {
  stop: TripStop;
  dayCount: number;
  /** Visible stops sharing this stop's day, this one included. */
  dayStopCount: number;
}) {
  const moveTripStopToDay = useAppStore((s) => s.moveTripStopToDay);
  const [open, setOpen] = useState(false);

  const day = stopDay(stop);
  const isLastDay = day === dayCount;
  // Pushing the only stop of the last day further out leaves the same number of
  // days, which normalizeDays compacts back to the same layout.
  const aloneOnLastDay = isLastDay && dayStopCount === 1;

  const moves: DayMove[] = [
    { label: "Earlier day", targetDay: day - 1, disabled: day <= 1 },
    {
      label: isLastDay ? "New day at the end" : "Later day",
      targetDay: day + 1,
      disabled: aloneOnLastDay,
    },
    ...(isLastDay
      ? []
      : [
          {
            label: "New day at the end",
            targetDay: dayCount + 1,
            disabled: false,
          },
        ]),
  ];

  return (
    <span
      className="trip-day-move"
      onKeyDown={(event: KeyboardEvent<HTMLSpanElement>) => {
        if (event.key === "Escape" && open) setOpen(false);
      }}
    >
      <button
        type="button"
        className="pill touch-target"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Day ${day} · move ${stop.place.name} to another day`}
        onClick={() => setOpen((v) => !v)}
      >
        Day {day}
      </button>
      {open && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="menu-popover trip-day-menu" role="menu">
            <p className="menu-popover-title">Move to</p>
            {moves.map((move) => (
              <button
                key={move.label}
                type="button"
                role="menuitem"
                className="menu-item touch-target"
                disabled={move.disabled}
                onClick={() => {
                  moveTripStopToDay(stop.placeKey, move.targetDay);
                  setOpen(false);
                }}
              >
                <span className="menu-item-label">{move.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </span>
  );
}

function TripStopRow({
  stop,
  legKm,
  driveLeg,
  insight,
  stayUrl,
  dayCount,
  dayStopCount,
  isFirstInDay,
  isLastInDay,
}: {
  stop: TripStop;
  legKm: number | null;
  /** Routed leg from the previous stop; null keeps the straight-line display. */
  driveLeg?: DriveLeg | null;
  insight?: StopInsight;
  /** Pre-built Booking.com link for this stop's nights; absent = no link. */
  stayUrl?: string;
  dayCount: number;
  dayStopCount: number;
  isFirstInDay: boolean;
  isLastInDay: boolean;
}) {
  const setPreviewPlace = useAppStore((s) => s.setPreviewPlace);
  const removeFromTrip = useAppStore((s) => s.removeFromTrip);
  const moveTripStopWithinDay = useAppStore((s) => s.moveTripStopWithinDay);
  const system = useAppStore((s) => s.unitSystem);

  return (
    // .reveal (§5.3): a newly added or moved stop rises in on mount so the user
    // sees where it landed. Only newly inserted <li>s animate - existing rows
    // keep their DOM node across renders and don't re-run the entrance.
    <li className="trip-stop reveal">
      {legKm !== null && (
        <span className="trip-leg">
          ↳{" "}
          {driveLeg
            ? `${formatDriveTime(driveLeg.minutes)} · ${formatDistance(driveLeg.km, system)}`
            : formatDistance(legKm, system)}
        </span>
      )}
      <div className="trip-stop-row">
        <button
          type="button"
          className="trip-stop-main"
          onClick={() => setPreviewPlace(stop.place)}
        >
          <span className="place-name">
            {stop.place.name}{" "}
            <span className="place-flag">
              {countryFlag(stop.place.country)}
            </span>
            <TerrainTag elevation={stop.place.elevation} />
          </span>
          {insight && <StopMeta insight={insight} />}
          {insight && !insight.plan.beyondHorizon && (
            <StopHolidayFlag
              place={stop.place}
              date={insight.plan.assignedDate}
            />
          )}
        </button>
        <span className="trip-stop-actions">
          <DayStepper
            stop={stop}
            dayCount={dayCount}
            dayStopCount={dayStopCount}
          />
          <button
            type="button"
            className="trip-icon-btn touch-target"
            aria-label={`Move ${stop.place.name} earlier in the day`}
            disabled={isFirstInDay}
            onClick={() => moveTripStopWithinDay(stop.placeKey, -1)}
          >
            <ChevronUp size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="trip-icon-btn touch-target"
            aria-label={`Move ${stop.place.name} later in the day`}
            disabled={isLastInDay}
            onClick={() => moveTripStopWithinDay(stop.placeKey, 1)}
          >
            <ChevronDown size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="trip-icon-btn trip-icon-remove touch-target"
            aria-label={`Remove ${stop.place.name}`}
            onClick={() => removeFromTrip(stop.placeKey)}
          >
            <X size={16} aria-hidden />
          </button>
        </span>
      </div>
      {stayUrl && (
        <a
          className="trip-stop-stay"
          href={stayUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Find a stay ↗
        </a>
      )}
    </li>
  );
}

function ShareTripButton({ trip }: { trip: Trip }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}?trip=${encodeTrip(trip)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: trip.name, url });
        return;
      } catch {
        // user dismissed the share sheet - fall through to copy
      }
    }
    try {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked (e.g. insecure context) - nothing more we can do
    }
  };
  return (
    <button type="button" className="pill touch-target" onClick={share}>
      <Share2 size={15} aria-hidden /> {copied ? "Link copied" : "Share"}
    </button>
  );
}

/** Delete with an inline confirm in place of the button (DESIGN-LANGUAGE §7.2). */
function DeleteTripButton({ trip }: { trip: Trip }) {
  const deleteTrip = useAppStore((s) => s.deleteTrip);
  const [confirming, setConfirming] = useState(false);
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  // The pressed button unmounts, so focus would otherwise fall to <body>.
  // Cancel takes it rather than Delete: it lands where the original button was,
  // which is where an impatient second tap goes.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  if (!confirming) {
    return (
      <button
        type="button"
        className="pill trip-action-danger touch-target"
        onClick={() => setConfirming(true)}
      >
        <Trash2 size={15} aria-hidden /> Delete trip
      </button>
    );
  }

  return (
    <span
      className="trip-confirm"
      role="group"
      aria-label={`Delete ${trip.name}`}
    >
      <span className="trip-confirm-text">Delete trip?</span>
      <button
        ref={cancelRef}
        type="button"
        className="pill touch-target"
        onClick={() => setConfirming(false)}
      >
        Cancel
      </button>
      <button
        type="button"
        className="pill trip-action-danger touch-target"
        onClick={() => deleteTrip(trip.id)}
      >
        <Trash2 size={15} aria-hidden /> Delete
      </button>
    </span>
  );
}

function ActiveTrip({ trip }: { trip: Trip }) {
  const renameActiveTrip = useAppStore((s) => s.renameActiveTrip);
  const optimizeTripOrder = useAppStore((s) => s.optimizeTripOrder);
  const enterTripView = useAppStore((s) => s.enterTripView);
  const openSuggest = useAppStore((s) => s.openSuggest);
  const currency = useAppStore((s) => s.currency);
  const system = useAppStore((s) => s.unitSystem);
  const { byKey, isLoading } = useTripPlan(trip);
  const { isBanned } = useBannedFilter();

  // Banned stops are hidden from the itinerary without renumbering days or
  // mutating the saved trip - un-banning brings them straight back.
  const ordered = orderedStops(trip).filter((stop) => !isBanned(stop.place));
  const dayCount = tripDayCount(trip);

  const pinnableStopCount = trip.stops.filter(
    (stop) => stop.place.kind !== "home",
  ).length;
  // The same dates useTripPlan schedules against. Computing a window here
  // independently made the day heads disagree with the assigned days the moment
  // a user picked a range that does not start today.
  const { dates } = useTravelDates("week");

  // Day N is always the range start plus N-1. planTrip clamps its assignedDate
  // to the last scheduled date, so reading a date off the plan repeats that day
  // for every stop past the end instead of naming the real one.
  const dayDate = (day: number) =>
    dates.length > 0 ? addIsoDays(dates[0], day - 1) : "";
  const isBeyondHorizon = (day: number) =>
    dates.length > 0 && day > dates.length;

  // Leg distance from the previous stop in visiting order (origin for the first).
  const legByKey = new Map<string, number | null>();
  ordered.forEach((stop, i) => {
    const prev = i === 0 ? trip.origin : ordered[i - 1].place;
    legByKey.set(stop.placeKey, prev ? haversineKm(prev, stop.place) : null);
  });

  // Header total over the same visible (ban-filtered, origin-inclusive) chain
  // as the drive time below - identical to tripTotalKm when nothing is banned.
  const visibleTotalKm = ordered.reduce(
    (sum, stop) => sum + (legByKey.get(stop.placeKey) ?? 0),
    0,
  );

  // One routed request for the origin (when set) plus the whole stop chain,
  // so the drive-time total measures the same journey as tripTotalKm. Null
  // while loading / skipped / unroutable - legs keep the straight-line km.
  const stopCoords = ordered.map((s) => ({
    lat: s.place.lat,
    lon: s.place.lon,
  }));
  const driveChain = trip.origin
    ? [{ lat: trip.origin.lat, lon: trip.origin.lon }, ...stopCoords]
    : stopCoords;
  // The same ban-filtered chain in visiting order, handed to Google Maps - the
  // last retyping step between "trip planned" and "in the car". Null when the
  // chain is too short or a coordinate is unusable.
  const directions = tripDirectionsUrl(driveChain);
  const { route: driveRoute } = useDriveRoute(
    driveChain.length >= 2 ? driveChain : null,
  );
  // With an origin, legs[0] is origin→first stop, so each stop's incoming leg
  // is legs[i]; without one, the first stop has no leg and legs shift by one.
  const driveLegByKey = new Map<string, DriveLeg>();
  driveRoute?.legs.forEach((leg, i) => {
    const stop = trip.origin ? ordered[i] : ordered[i + 1];
    if (stop) driveLegByKey.set(stop.placeKey, leg);
  });

  // A stop's nights run from its own day to the day the itinerary moves on.
  // Reading check-out off the *next stop* gave a zero-night span - which the
  // builder rejects - for every stop sharing a day with the one after it, and
  // addStop lands new stops on the current last day, so that was most of them.
  const stayUrlByKey = new Map<string, string>();
  ordered.forEach((stop, i) => {
    const day = stopDay(stop);
    const checkIn = dayDate(day);
    if (!checkIn) return;
    const nextDay = ordered
      .slice(i + 1)
      .map(stopDay)
      .find((d) => d > day);
    const checkOut = dayDate(nextDay ?? day + 1);
    try {
      stayUrlByKey.set(
        stop.placeKey,
        buildBookingUrl({
          placeName: stop.place.name,
          countryName: countryDisplayName(stop.place),
          checkIn,
          checkOut,
          currency,
        }),
      );
    } catch {
      // malformed place name - skip the link for this stop
    }
  });

  const canOptimize = trip.origin !== undefined && trip.stops.length >= 3;

  return (
    <section
      className="active-trip"
      id="trip-panel"
      role="tabpanel"
      aria-label={trip.name}
    >
      <div className="trip-heading">
        <input
          key={trip.id}
          className="trip-name-input"
          defaultValue={trip.name}
          aria-label="Trip name"
          placeholder="Name this trip"
          onBlur={(e) => renameActiveTrip(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
        />
        <p className="trip-meta">
          {trip.origin && <span>From {trip.origin.label}</span>}
          {trip.stops.length > 0 && (
            <>
              <span>
                {dayCount} {dayCount === 1 ? "day" : "days"}
              </span>
              <span>
                {trip.stops.length} {trip.stops.length === 1 ? "stop" : "stops"}
              </span>
              <span>
                {formatDistance(visibleTotalKm, system)}
                {isLoading ? " · planning…" : ""}
              </span>
              <span>
                {driveRoute
                  ? `${formatDriveTime(driveRoute.totalMinutes)} by car`
                  : ""}
              </span>
            </>
          )}
        </p>
      </div>

      {trip.stops.length === 0 ? (
        <p className="trip-empty">
          No stops yet. Add places from the map, a search, or any place's detail
          - they land here. The arrows reorder a stop inside its day; the Day
          pill moves it to another one.
        </p>
      ) : (
        Array.from({ length: dayCount }, (_, i) => i + 1).map((day) => {
          const dayStops = ordered.filter((s) => stopDay(s) === day);
          // A day left empty only by banned stops is skipped, but its number is
          // never reused - the surviving days keep their original Day N badges.
          if (dayStops.length === 0) return null;
          const beyond = isBeyondHorizon(day);
          const headerDate = dayDate(day);
          return (
            <div className="trip-day" key={day}>
              <div className="trip-day-head">
                <span className="trip-day-badge">Day {day}</span>
                <span className="trip-day-date">
                  {beyond
                    ? formatWeekendDate(headerDate)
                    : dayLabel(headerDate)}
                </span>
                {beyond && (
                  <span className="trip-day-note">no forecast yet</span>
                )}
                <span className="trip-day-count">
                  {dayStops.length} {dayStops.length === 1 ? "stop" : "stops"}
                </span>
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
          );
        })
      )}

      {/* Three bands, not one run of six pills: what you do with a finished trip,
          the tools that change it, and the one action that destroys it. */}
      <div className="trip-footer">
        {trip.stops.length > 0 && (
          <button
            type="button"
            className="pill trip-action-primary touch-target"
            onClick={() => enterTripView(trip.id)}
          >
            <Navigation size={15} aria-hidden /> Start trip view
          </button>
        )}
        <div className="trip-footer-tools">
          {directions && (
            <a
              className="pill trip-directions touch-target"
              href={directions.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation size={15} aria-hidden /> Open in Maps ↗
            </a>
          )}
          {canOptimize && (
            <button
              type="button"
              className="pill touch-target"
              onClick={optimizeTripOrder}
            >
              <Wand2 size={15} aria-hidden /> Optimize order
            </button>
          )}
          {/* The cart-to-solver direction. The trip id is both the seed and the
              write-back target; whether its stops can actually be pinned is the
              hook's call, since MUST_INCLUDE_MAX_KEYS is a solver limit. */}
          <button
            type="button"
            className="pill touch-target"
            onClick={() => openSuggest(trip.id)}
          >
            <Sparkles size={15} aria-hidden />{" "}
            {pinnableStopCount > 0 ? "Fill out this trip" : "Suggest stops"}
          </button>
          {trip.stops.length > 0 && <ShareTripButton trip={trip} />}
          {/* Google caps a public Maps URL at 9 waypoints and the builder drops the
              tail, so losing stops has to be said out loud, not discovered in the
              car. It sits with the link it is about, not at the end of the footer. */}
          {directions?.truncated && (
            <p className="trip-directions-note">
              Maps takes 9 waypoints - the last {directions.droppedPoints}{" "}
              {directions.droppedPoints === 1 ? "stop is" : "stops are"} not in
              this link.
            </p>
          )}
        </div>
        <div className="trip-footer-danger">
          <DeleteTripButton key={trip.id} trip={trip} />
        </div>
      </div>
    </section>
  );
}

/**
 * The trip switcher. `role="tablist"` is a keyboard contract (DESIGN-LANGUAGE
 * §7.1), so it carries roving tabindex and arrow-key navigation; the "new trip"
 * button sits outside it because it is not a tab. The strip scrolls rather than
 * wraps, so the selected tab is kept in view - see the effect below.
 */
function TripTabs({
  trips,
  activeTripId,
}: {
  trips: Trip[];
  activeTripId: string | null;
}) {
  const setActiveTrip = useAppStore((s) => s.setActiveTrip);
  const listRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = trips.findIndex((t) => t.id === activeTripId);
  const rovingIndex = activeIndex >= 0 ? activeIndex : 0;

  // A tab can become selected while off screen: arrow keys walk past the right
  // edge, and a newly created trip lands at the far end without the user having
  // touched the strip. Nudging the strip's own scrollLeft rather than calling
  // scrollIntoView keeps the panel's vertical scroll exactly where it was.
  useEffect(() => {
    const list = listRef.current;
    const tab = tabRefs.current[rovingIndex];
    if (!list || !tab) return;
    const listBox = list.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    if (tabBox.left < listBox.left) {
      list.scrollBy({ left: tabBox.left - listBox.left });
    } else if (tabBox.right > listBox.right) {
      list.scrollBy({ left: tabBox.right - listBox.right });
    }
  }, [rovingIndex]);

  const onKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const step =
      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (index + step + trips.length) % trips.length;
    setActiveTrip(trips[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <div
      className="trip-chip-tabs"
      role="tablist"
      aria-label="Your trips"
      ref={listRef}
    >
      {trips.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => {
            tabRefs.current[i] = el;
          }}
          type="button"
          role="tab"
          aria-selected={t.id === activeTripId}
          aria-controls="trip-panel"
          tabIndex={i === rovingIndex ? 0 : -1}
          className={`pill trip-chip touch-target${t.id === activeTripId ? " is-active" : ""}`}
          // The label is capped at 16ch on screen; the element's text is still
          // the whole name, so the accessible name is untouched and this only
          // adds the pointer path to it.
          title={t.name}
          onClick={() => setActiveTrip(t.id)}
          onKeyDown={(event) => onKeyDown(event, i)}
        >
          <span className="trip-chip-name">{t.name}</span>
          <span className="count-badge trip-chip-count">{t.stops.length}</span>
        </button>
      ))}
    </div>
  );
}

export function TripsView() {
  const trips = useAppStore((s) => s.trips);
  const activeTripId = useAppStore((s) => s.activeTripId);
  const closeTrips = useAppStore((s) => s.closeTrips);
  const createTrip = useAppStore((s) => s.createTrip);
  const openSuggest = useAppStore((s) => s.openSuggest);
  const suggestOpen = useAppStore((s) => s.suggestOpen);

  const activeTrip = trips.find((t) => t.id === activeTripId) ?? null;

  // The solver takes over the whole trips surface rather than layering over it:
  // it owns a back button and its own parameters, and the cart underneath would
  // only compete for the same scroll.
  if (suggestOpen) return <TripSuggestionsView />;

  return (
    <div className="trips-view">
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button
            type="button"
            className="back-button"
            onClick={closeTrips}
            aria-label="Back"
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          <h2 className="trips-title">
            <Route size={20} strokeWidth={2.2} aria-hidden /> Trips
          </h2>
        </div>
      </header>

      {trips.length === 0 ? (
        <div className="trips-empty">
          <p>
            Plan a sunny route. Collect places into a trip and see the whole
            itinerary - which day, when the sun's up, how far between stops.
          </p>
          <div className="trips-empty-actions">
            <button
              type="button"
              className="pill trip-action-primary touch-target"
              onClick={() => createTrip()}
            >
              <Plus size={15} aria-hidden /> New trip
            </button>
            {/* Two ways in, deliberately equal weight: build it yourself when you
                know where you are going, or be told when you do not. */}
            <button
              type="button"
              className="pill touch-target"
              onClick={() => openSuggest(null)}
            >
              <Sparkles size={15} aria-hidden /> Suggest a trip
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="trip-chips">
            <TripTabs trips={trips} activeTripId={activeTripId} />
            <button
              type="button"
              className="pill touch-target"
              aria-label="New trip"
              onClick={() => createTrip()}
            >
              <Plus size={18} aria-hidden />
            </button>
          </div>
          {activeTrip && <ActiveTrip trip={activeTrip} />}
        </>
      )}
    </div>
  );
}
