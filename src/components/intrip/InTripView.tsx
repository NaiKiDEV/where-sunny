import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { sunGlareAhead } from '../../core/sun/solarPosition';
import { orderedStops } from '../../core/trip/trip';
import { deriveTripHud } from '../../core/trip/hud';
import { applyFix, goBack, skipToNext, startRun, type TripRun } from '../../core/trip/run';
import type { LatLon } from '../../core/types';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useLiveLocation } from '../../hooks/useLiveLocation';
import { useRouteAhead } from '../../hooks/useRouteAhead';
import { useTripPlan } from '../../hooks/useTripPlan';
import { useWakeLock } from '../../hooks/useWakeLock';
import { formatDistance } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { ArrivalCard } from './ArrivalCard';
import { DriveSheetPlaceholder } from './DriveSheetPlaceholder';
import { RecenterChip } from './RecenterChip';
import { RoadAheadStrip } from './RoadAheadStrip';
import { TripProgressHeader } from './TripProgressHeader';

/** Below this speed (m/s ~ 3.6 km/h) we don't trust a moving ETA. */
const MIN_ETA_SPEED_MPS = 1;
const MINUTES_PER_DAY = 24 * 60;

/**
 * One drive through the trip. Deliberately component state and never persisted:
 * it is a live session, and a stale cursor rehydrated a week later would be
 * worse than no cursor at all.
 */
interface RunSession {
  tripId: string;
  run: TripRun;
  /**
   * The fix already folded in. The stop list can change mid-drive (a ban
   * toggled), and re-folding the same fix would double-count toward the
   * arrival confirm streak.
   */
  fix: LatLon;
}

/** "HH:MM" -> minutes past local midnight, or null when unparseable. */
function clockToMinutes(hhmm: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Local clock `mins` minutes from now, as "HH:MM". */
function addMinutesToClock(mins: number): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() + mins);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * The In-Trip ("follow-me") surface. Owns the live-location stream, the wake
 * lock, and the run state that decides which stop is next, derives progress
 * along the planned route, and lays the heads-up chrome over the follow map
 * (which MapView drives from the nav frame this pushes to the store). The
 * container itself is click-through; only the chrome takes pointer events, so
 * the map stays draggable underneath.
 */
export function InTripView() {
  const trips = useAppStore((s) => s.trips);
  const inTripTripId = useAppStore((s) => s.inTripTripId);
  const following = useAppStore((s) => s.inTripFollowing);
  const setNavFrame = useAppStore((s) => s.setNavFrame);
  const setFollowing = useAppStore((s) => s.setInTripFollowing);
  const exitTripView = useAppStore((s) => s.exitTripView);
  const system = useAppStore((s) => s.unitSystem);
  const { isBanned } = useBannedFilter();

  const trip = trips.find((t) => t.id === inTripTripId) ?? null;
  const tripId = trip?.id ?? null;
  const live = useLiveLocation(true);
  useWakeLock(true);

  // Feed each fix to the store so MapView's follow camera and heading puck track it.
  useEffect(() => {
    if (live.coord) {
      setNavFrame({ coord: live.coord, headingDeg: live.headingDeg, speedMps: live.speedMps });
    }
  }, [live.coord, live.headingDeg, live.speedMps, setNavFrame]);

  // The overlay has one exit button; a keyboard user needs Escape too
  // (DESIGN-LANGUAGE §7.1). No focus trap: the map underneath is deliberately
  // live, so claiming aria-modal would be a lie.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exitTripView();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exitTripView]);

  const plan = useTripPlan(trip);

  // Same ban filter TripsView and the map's route chain apply. Without it the
  // header counted stops the itinerary does not show ("Stop 3 of 5" against a
  // visible list of 4) and the run could drive toward a hidden place.
  const orderedStopList = useMemo(
    () => (trip ? orderedStops(trip).filter((s) => !isBanned(s.place)) : []),
    [trip, isBanned],
  );

  const [session, setSession] = useState<RunSession | null>(null);

  useEffect(() => {
    const coord = live.coord;
    if (tripId === null || coord === null || orderedStopList.length === 0) return;
    setSession((prev) => {
      if (prev === null || prev.tripId !== tripId) {
        // Seeded from the first real fix, never from null: with no fix the
        // departure guard starts closed and a driver who begins the trip
        // already parked at stop 0 could never latch it.
        return { tripId, run: startRun(orderedStopList, coord), fix: coord };
      }
      if (prev.fix === coord) return prev;
      const run = applyFix(prev.run, orderedStopList, { coord, accuracyM: live.accuracyM });
      // applyFix returns the same object when the fix changed nothing, and a
      // fix that changed nothing is safe to fold again, so keep the old session.
      return run === prev.run ? prev : { tripId, run, fix: coord };
    });
  }, [tripId, orderedStopList, live.coord, live.accuracyM]);

  const stepCursor = useCallback((step: (run: TripRun) => TripRun) => {
    setSession((prev) => (prev === null ? prev : { ...prev, run: step(prev.run) }));
  }, []);

  const run = session !== null && session.tripId === tripId ? session.run : null;

  // Progress anchor = vertex 0 of the chain: the trip's origin if it has one,
  // otherwise the live position. Without an anchor a leg always points at a
  // *later* vertex, so the first stop could never be the "next stop" and the
  // whole drive to it got mis-attributed to stop 2 (origin-less trips).
  const anchor: LatLon | null = trip?.origin
    ? { lat: trip.origin.lat, lon: trip.origin.lon }
    : live.coord;
  const chain: LatLon[] = anchor
    ? [anchor, ...orderedStopList.map((s) => ({ lat: s.place.lat, lon: s.place.lon }))]
    : [];

  // Every geometry-and-cursor derivation lives in core/trip/hud, where the
  // latched-arrival and cursor-stop invariants are pinned by tests. Arrival is
  // latched write-once by the run, so it cannot chatter as GPS drifts - the old
  // unlatched distance test declared the trip finished from 35 of 120 realistic
  // fixes on a loop.
  const {
    cursor,
    stopCount,
    stopNumber,
    nextStop,
    finalStopName,
    afterNextName,
    noStopsLeft,
    tripComplete,
    distanceToNextKm,
    remainingKm,
    offRoute,
    progress,
  } = deriveTripHud({ run, stops: orderedStopList, chain, live: live.coord });

  const insight = nextStop ? plan.byKey.get(nextStop.placeKey) ?? null : null;
  const headingForAhead = live.headingDeg ?? progress?.bearingToNextDeg ?? null;

  // Rough ETA from recent speed; deliberately approximate (no routing).
  const etaMinutes =
    distanceToNextKm !== null && live.speedMps && live.speedMps > MIN_ETA_SPEED_MPS
      ? Math.round((distanceToNextKm * 1000) / live.speedMps / 60)
      : null;

  const nextStopCoord: LatLon | null = nextStop
    ? { lat: nextStop.place.lat, lon: nextStop.place.lon }
    : null;
  const { flags: roadFlags, arrivalHour, tempTrend, pending: roadPending } = useRouteAhead({
    live: live.coord,
    headingDeg: headingForAhead,
    nextStop: nextStopCoord,
    distanceToNextKm,
    etaMinutes,
    enabled: true,
  });

  // Driving into a low rising/setting sun roughly along the heading = glare risk.
  const sunGlare =
    live.coord !== null && headingForAhead !== null
      ? sunGlareAhead(live.coord, headingForAhead, new Date())
      : false;

  // "Arriving after dark": prefer the hourly day/night flag at arrival, else the
  // daily sunset clock vs the rough arrival time.
  const sunsetMinutes = insight?.sunset ? clockToMinutes(insight.sunset) : null;
  const nowMinutes = new Date().getHours() * 60 + new Date().getMinutes();
  const arrivalMinutes = etaMinutes !== null ? nowMinutes + etaMinutes : null;
  const afterSunset = arrivalHour
    ? !arrivalHour.isDay
    : arrivalMinutes !== null &&
      sunsetMinutes !== null &&
      arrivalMinutes < MINUTES_PER_DAY &&
      arrivalMinutes > sunsetMinutes;

  const arrivalClock = etaMinutes !== null ? addMinutesToClock(etaMinutes) : null;

  const locating = live.coord === null && (live.status === 'locating' || live.status === 'idle');
  // Why the sheet cannot show a drive yet, or null when it can. Every branch
  // ends in a message: an unexplained placeholder is worse than a slow one, and
  // `live.error` is null on some failure paths, so it cannot be the last word.
  const blockedMessage =
    live.coord === null
      ? locating
        ? 'Locating you…'
        : (live.error ?? 'Location unavailable')
      : stopCount === 0
        ? // Every stop is hidden by the banned-country filter, so there is
          // nothing to drive to. Saying so beats an empty card (§8).
          'No stops to drive to on this trip.'
        : null;

  // Design node nMBod ("Trip Progress"): one segment per leg of the chain
  // (anchor -> stop 1 -> ... -> last stop, so stopCount legs total), the first
  // `completedLegs` of them filled. Clamped because a cursor that has run past
  // the last stop (trip complete, or every remaining stop skipped) must still
  // read as a full bar, not one short.
  const completedLegs = Math.min(cursor, stopCount);
  const progressText =
    stopCount > 0
      ? `Stop ${stopNumber} of ${stopCount}${
          afterNextName
            ? ` · then ${afterNextName}${
                remainingKm !== null ? `, ${formatDistance(remainingKm, system)} further` : ''
              }`
            : ''
        }`
      : null;

  return (
    <div className="intrip">
      <TripProgressHeader tripName={trip?.name ?? 'Trip'} offRoute={offRoute} onExit={exitTripView} />
      <div className="intrip-foot">
        <RecenterChip
          visible={!following && live.status === 'tracking'}
          onRecenter={() => setFollowing(true)}
        />
        {/* The sheet is always mounted, holding its full height from the first
            frame. It used to be replaced by a small floating line of text while
            the first fix landed, which moved the map under the driver's thumb
            the moment the real card took over. */}
        <div className="intrip-sheet">
          {blockedMessage !== null ? (
            <DriveSheetPlaceholder message={blockedMessage} busy={locating} />
          ) : (
            <>
              {noStopsLeft && (
                <div className="intrip-arrived" role="status">
                  <p className="intrip-arrived-text">
                    {tripComplete && finalStopName
                      ? `You've arrived at ${finalStopName}`
                      : 'No stops left - the last one was skipped'}
                  </p>
                  <div className="intrip-nav intrip-nav-centered">
                    <ButtonGhost
                      icon={ChevronLeft}
                      label="Back a stop"
                      size="compact"
                      onClick={() => stepCursor(goBack)}
                      className="intrip-nav-btn"
                    />
                    <ButtonGhost
                      label="End trip view"
                      size="compact"
                      onClick={exitTripView}
                      className="intrip-nav-btn"
                    />
                  </div>
                </div>
              )}
              {/* Arrival sits alongside the road-ahead flags, never in place of
                  them - swapping the whole HUD out meant one bad fix wiped the
                  view - so RoadAheadStrip renders on its own, not nested inside
                  the nextStop check below. */}
              {nextStop && (
                <ArrivalCard
                  stop={nextStop}
                  insight={insight}
                  arrivalHour={arrivalHour}
                  distanceKm={distanceToNextKm}
                  etaMinutes={etaMinutes}
                  arrivalClock={arrivalClock}
                  afterSunset={afterSunset}
                />
              )}
              <RoadAheadStrip
                flags={roadFlags}
                glare={sunGlare}
                tempTrend={tempTrend}
                pending={roadPending}
              />
              {nextStop && (
                // A closed road or a changed plan traps a purely monotonic
                // cursor, so the override is part of the surface.
                <div className="intrip-nav">
                  <ButtonGhost
                    icon={ChevronLeft}
                    label="Previous stop"
                    size="compact"
                    disabled={cursor <= 0}
                    onClick={() => stepCursor(goBack)}
                    className="intrip-nav-btn"
                  />
                  <ButtonGhost
                    icon={ChevronRight}
                    label="Skip to next stop"
                    size="compact"
                    onClick={() => stepCursor(skipToNext)}
                    className="intrip-nav-btn"
                  />
                </div>
              )}
              <div className="intrip-progress">
                <div className="intrip-progress-track" aria-hidden="true">
                  {Array.from({ length: stopCount }, (_, i) => (
                    <span
                      key={i}
                      className={
                        i < completedLegs ? 'intrip-progress-seg is-done' : 'intrip-progress-seg'
                      }
                    />
                  ))}
                </div>
                {progressText && <p className="intrip-progress-text">{progressText}</p>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
