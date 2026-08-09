import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  CalendarDays,
  CarFront,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Navigation,
  Plus,
  Route,
  Share2,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { codeOf } from "../../core/bannedCountries";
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
  dayLabel,
  formatDateRangeCompact,
  formatDistance,
  formatDriveTime,
  formatSunHours,
  formatTemp,
  formatWeekendDate,
  tripDirectionsUrl,
  type TempUnit,
} from "../../lib/format";
import { scoreVar } from "../../lib/scoreColor";
import { useAppStore } from "../../state/store";
import { ButtonGhost } from "../ui/ButtonGhost";
import { ButtonPrimary } from "../ui/ButtonPrimary";
import { InsetNote } from "../ui/InsetNote";
import { ScreenHeader } from "../ui/ScreenHeader";
import { SectionLabel } from "../ui/SectionLabel";
import { StatPair } from "../ui/StatPair";
import { StopCard } from "../ui/StopCard";
import { TripCard } from "../ui/TripCard";
import { useEscapeKey } from "../widgets/overlayHooks";
import { TerrainTag } from "./TerrainTag";
import { TripSuggestionsView } from "./TripSuggestionsView";

// Only nudge "sunnier on X" when the better day is meaningfully better.
const BETTER_DAY_MARGIN = 12;

/** Real per-stop scores only - a day with nothing scored yet reads as unknown
 *  (a neutral rail dot), never a fabricated 0 that would paint it "Gloomy". */
function dayAvgScore(stops: TripStop[], byKey: Map<string, StopInsight>): number | null {
  const scores: number[] = [];
  for (const stop of stops) {
    const plan = byKey.get(stop.placeKey)?.plan;
    if (plan?.forecast && !plan.beyondHorizon) scores.push(plan.forecast.score);
  }
  return scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
}

interface StopCardInfo {
  meta: string;
  score: number;
  betterElsewhere: boolean;
}

/**
 * StopCard has exactly one meta line and one score number, so every signal
 * the old row carried (sun hours, temp, sunset, sea temp, "sunnier
 * elsewhere") has to fit that line or ride alongside as its own badge - see
 * the badges row in TripStopRow for the parts that did not fit (holiday flag,
 * terrain tag, the "sunnier" nudge).
 */
function stopCardInfo(insight: StopInsight | undefined, unit: TempUnit): StopCardInfo {
  const forecast = insight?.plan.forecast;
  if (!insight || !forecast || insight.plan.beyondHorizon) {
    return { meta: "No forecast yet", score: 0, betterElsewhere: false };
  }
  const { best, assignedDate } = insight.plan;
  const parts = [`${formatSunHours(forecast.sunshineDuration)} sun`, formatTemp(forecast.tempMax, unit)];
  if (insight.sunset) parts.push(`sets ${insight.sunset}`);
  if (insight.seaTempC !== undefined) parts.push(`sea ${formatTemp(insight.seaTempC, unit)}`);
  const betterElsewhere =
    !!best && best.date !== assignedDate && best.score - forecast.score >= BETTER_DAY_MARGIN;
  return { meta: parts.join(" · "), score: forecast.score, betterElsewhere };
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
  const [dropUp, setDropUp] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useEscapeKey(open, () => setOpen(false));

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

  // Measured rather than estimated (the menu carries two or three items
  // depending on the stop): a stop near the end of a long itinerary sits close
  // enough to the bottom of the viewport that the default downward menu opens
  // off-screen. Layout effect, so the flip is decided before the first paint.
  useLayoutEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const trigger = triggerRef.current;
    if (!menu || !trigger) return;
    const { top, bottom } = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - bottom;
    setDropUp(spaceBelow < menu.offsetHeight && top > spaceBelow);
  }, [open]);

  const close = () => {
    setOpen(false);
    setDropUp(false);
  };

  return (
    <span className="trip-day-move">
      <button
        ref={triggerRef}
        type="button"
        className="trip-day-pill touch-target"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Day ${day} · move ${stop.place.name} to another day`}
        onClick={() => (open ? close() : setOpen(true))}
      >
        Day {day}
        <ChevronDown className="trip-day-pill-caret" size={13} aria-hidden />
      </button>
      {open && (
        <>
          <div className="menu-backdrop" onClick={close} />
          <div
            ref={menuRef}
            className={`menu-popover trip-day-menu${dropUp ? " is-drop-up" : ""}`}
            role="menu"
          >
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
                  close();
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
  const unit = useAppStore((s) => s.unit);

  const { meta, score, betterElsewhere } = stopCardInfo(insight, unit);
  const showHolidayFlag = !!insight && !insight.plan.beyondHorizon;

  return (
    // .reveal (§5.3): a newly added or moved stop rises in on mount so the user
    // sees where it landed. Only newly inserted <li>s animate - existing rows
    // keep their DOM node across renders and don't re-run the entrance.
    <li className="trip-stop reveal">
      {legKm !== null && (
        <span className="trip-leg">
          <CarFront size={15} strokeWidth={2} aria-hidden />
          {driveLeg
            ? `${formatDriveTime(driveLeg.minutes)} · ${formatDistance(driveLeg.km, system)}`
            : formatDistance(legKm, system)}
        </span>
      )}
      <StopCard
        name={stop.place.name}
        country={codeOf(stop.place)}
        meta={meta}
        score={score}
        onClick={() => setPreviewPlace(stop.place)}
      />
      {/* Design node pjzDv "Stop Actions": its own full-width row under the
          card, day pill at one end and the three reorder controls at the
          other - not a cluster crowded in beside the card. */}
      <span className="trip-stop-actions">
        <DayStepper
          stop={stop}
          dayCount={dayCount}
          dayStopCount={dayStopCount}
        />
        <span className="trip-stop-buttons">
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
      </span>
      <span className="trip-stop-badges">
        <TerrainTag elevation={stop.place.elevation} />
        {showHolidayFlag && (
          <StopHolidayFlag place={stop.place} date={insight!.plan.assignedDate} />
        )}
        {betterElsewhere && (
          <span className="trip-stop-better">sunnier {dayLabel(insight!.plan.best!.date)}</span>
        )}
      </span>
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
    <ButtonGhost icon={Share2} label={copied ? "Link copied" : "Share"} onClick={share} />
  );
}

/** Delete with an inline confirm in place of the button (DESIGN-LANGUAGE §7.2). */
function DeleteTripButton({ trip, onDeleted }: { trip: Trip; onDeleted: () => void }) {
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
      <ButtonGhost
        icon={Trash2}
        label="Delete trip"
        className="trip-action-danger"
        onClick={() => setConfirming(true)}
      />
    );
  }

  return (
    <span
      className="trip-confirm"
      role="group"
      aria-label={`Delete ${trip.name}`}
    >
      <span className="trip-confirm-text">Delete trip?</span>
      {/* ButtonGhost is not ref-forwarding, and this is the one button in the
          file that needs a ref (see the focus effect above) - a plain button
          borrowing its classes gets the same look without adding forwardRef
          to a shared component for a single call site. */}
      <button
        ref={cancelRef}
        type="button"
        className="button-ghost touch-target"
        onClick={() => setConfirming(false)}
      >
        <span className="button-ghost-label">Cancel</span>
      </button>
      <ButtonGhost
        icon={Trash2}
        label="Delete"
        className="trip-action-danger"
        onClick={() => {
          deleteTrip(trip.id);
          onDeleted();
        }}
      />
    </span>
  );
}

interface TripItineraryProps {
  trip: Trip;
  /** Back to the B2 saved-trips list - local to TripsView, not a store action. */
  onBack: () => void;
  /** The trip this screen is showing no longer exists - go back to the list. */
  onDeleted: () => void;
}

/** B3 "Trip Itinerary": one saved trip's full day-by-day route. */
function TripItinerary({ trip, onBack, onDeleted }: TripItineraryProps) {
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

  const stopWord = `${trip.stops.length} ${trip.stops.length === 1 ? "stop" : "stops"}`;
  const dateRangeText =
    dayCount > 0 && dates.length > 0
      ? formatDateRangeCompact({ start: dayDate(1), end: dayDate(dayCount) })
      : null;
  const headerMeta = [
    trip.origin ? `From ${trip.origin.label}` : null,
    dateRangeText,
    trip.stops.length > 0 ? stopWord : null,
    isLoading ? "planning…" : null,
  ]
    .filter((part): part is string => !!part)
    .join(" · ");

  // Days a banned filter leaves empty keep their number - the surviving days
  // must not shift into the gap - so this is "which day numbers still have a
  // visible stop", not a straight 1..dayCount range.
  const renderedDays = Array.from({ length: dayCount }, (_, i) => i + 1).filter((day) =>
    ordered.some((s) => stopDay(s) === day),
  );

  // Real fetched scores only (docs/plans/trip-solver.md's straight-line hedge
  // is about the *solver*'s drive estimates, not this - every score here comes
  // from the same forecast fetch StopCard reads its own number from).
  const avgSun = dayAvgScore(ordered, byKey);

  return (
    <section className="itinerary-screen" aria-label={trip.name}>
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button
            type="button"
            className="back-button"
            onClick={onBack}
            aria-label="Back to trips"
          >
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
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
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
              value={driveRoute ? formatDriveTime(driveRoute.totalMinutes) : "–"}
            />
            <StatPair label="Distance" value={formatDistance(visibleTotalKm, system)} />
            <StatPair
              label="Avg sun"
              value={<span className="itinerary-summary-amber">{avgSun ?? "–"}</span>}
            />
          </div>

          <div className="itinerary-days">
            {renderedDays.map((day, index) => {
              const dayStops = ordered.filter((s) => stopDay(s) === day);
              const beyond = isBeyondHorizon(day);
              const headerDate = dayDate(day);
              const isLastRailDay = index === renderedDays.length - 1;
              const dotScore = dayAvgScore(dayStops, byKey);
              return (
                <div className="trip-day" key={day}>
                  <div className="itinerary-rail" aria-hidden="true">
                    <span
                      className="itinerary-dot"
                      style={{
                        background: dotScore !== null ? scoreVar(dotScore) : "var(--color-line-strong)",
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
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Three bands, not one run of six pills: what you do with a finished trip,
          the tools that change it, and the one action that destroys it. */}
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
          {/* The cart-to-solver direction. The trip id is both the seed and the
              write-back target; whether its stops can actually be pinned is the
              hook's call, since MUST_INCLUDE_MAX_KEYS is a solver limit. */}
          <ButtonGhost
            icon={Sparkles}
            label={pinnableStopCount > 0 ? "Fill out this trip" : "Suggest stops"}
            onClick={() => openSuggest(trip.id)}
          />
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
          <DeleteTripButton key={trip.id} trip={trip} onDeleted={onDeleted} />
        </div>
      </div>
    </section>
  );
}

interface TripListCardProps {
  trip: Trip;
  active: boolean;
  onOpen: () => void;
}

/**
 * One row on the B2 saved-trips list, as a <TripCard>. Mounts its own
 * forecast fetch (one batched request per trip, same shape as
 * TripItinerary's) so the sun-score profile is real data - but deliberately
 * skips useDriveRoute: core/routing/osrm.ts's fair-use note is explicit that
 * a mount per list item is the wrong shape for the OSRM demo server, so the
 * distance line stays on the straight-line total with no drive-time figure,
 * rather than firing one routed request per saved trip on every visit here.
 */
function TripListCard({ trip, active, onOpen }: TripListCardProps) {
  const system = useAppStore((s) => s.unitSystem);
  const { isBanned } = useBannedFilter();
  const { byKey, isLoading } = useTripPlan(trip);
  const { dates } = useTravelDates("week");

  const ordered = orderedStops(trip).filter((stop) => !isBanned(stop.place));
  const dayCount = tripDayCount(trip);
  const dayDate = (day: number) => (dates.length > 0 ? addIsoDays(dates[0], day - 1) : "");

  const stopWord = `${trip.stops.length} ${trip.stops.length === 1 ? "stop" : "stops"}`;
  const dateRangeText =
    dayCount > 0 && dates.length > 0
      ? formatDateRangeCompact({ start: dayDate(1), end: dayDate(dayCount) })
      : null;
  const when = dateRangeText
    ? `${dateRangeText} · ${stopWord}`
    : trip.stops.length > 0
      ? stopWord
      : "No stops yet";

  // Empty until the forecast lands - an unscored placeholder bar would read as
  // "Gloomy" for a day that is simply still loading.
  const days: number[] = isLoading
    ? []
    : Array.from({ length: dayCount }, (_, i) => {
        const dayStops = ordered.filter((s) => stopDay(s) === i + 1);
        return dayAvgScore(dayStops, byKey) ?? 0;
      });

  const legKmTotal = ordered.reduce((sum, stop, i) => {
    const prev = i === 0 ? trip.origin : ordered[i - 1].place;
    return sum + (prev ? haversineKm(prev, stop.place) : 0);
  }, 0);

  return (
    <TripCard
      name={trip.name}
      when={when}
      days={days}
      stops={ordered.length > 0 ? ordered.map((s) => s.place.name).join(" · ") : "No stops yet"}
      distance={ordered.length > 0 ? formatDistance(legKmTotal, system) : ""}
      active={active}
      onClick={onOpen}
    />
  );
}

export function TripsView() {
  const trips = useAppStore((s) => s.trips);
  const activeTripId = useAppStore((s) => s.activeTripId);
  const createTrip = useAppStore((s) => s.createTrip);
  const setActiveTrip = useAppStore((s) => s.setActiveTrip);
  const openSuggest = useAppStore((s) => s.openSuggest);
  const suggestOpen = useAppStore((s) => s.suggestOpen);

  // The B2/B3 split lives in the store rather than here because AppNav reads it:
  // the itinerary is a pushed surface, so the nav dock hides for it the same way
  // it does for a place detail or the solver.
  const itineraryOpen = useAppStore((s) => s.itineraryOpen);
  const setItineraryOpen = useAppStore((s) => s.setItineraryOpen);

  const activeTrip = trips.find((t) => t.id === activeTripId) ?? null;

  // The solver takes over the whole trips surface rather than layering over it:
  // it owns a back button and its own parameters, and the cart underneath would
  // only compete for the same scroll.
  if (suggestOpen) return <TripSuggestionsView />;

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
        />
      </div>
    );
  }

  return (
    <div className="trips-view">
      <ScreenHeader
        title="Trips"
        sub="Plan a sunny route. Collect places into a trip and see the whole itinerary - which day, when the sun's up, how far between stops."
      />
      <div className="trip-start-row">
        <ButtonPrimary icon={Sparkles} label="Suggest a trip" onClick={() => openSuggest(null)} fullWidth />
        <ButtonGhost icon={Plus} label="Blank" onClick={startBlankTrip} />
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
