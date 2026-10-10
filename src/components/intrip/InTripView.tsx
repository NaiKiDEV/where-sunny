import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { sunGlareAhead } from '../../core/sun/solarPosition';
import { orderedStops } from '../../core/trip/trip';
import { deriveTripHud } from '../../core/trip/hud';
import { applyFix, goBack, skipToNext, startRun, type TripRun } from '../../core/trip/run';
import type { LatLon } from '../../core/types';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useLiveLocation } from '../../hooks/useLiveLocation';
import { useInTripTrip } from '../../hooks/useActiveTrip';
import { useRouteAhead } from '../../hooks/useRouteAhead';
import { useTripPlan } from '../../hooks/useTripPlan';
import { useWakeLock } from '../../hooks/useWakeLock';
import { formatDistance } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { useEscapeKey } from '../widgets/overlayHooks';
import { ArrivalCard } from './ArrivalCard';
import { addMinutesToClock, arrivesAfterSunset, estimateEtaMinutes } from './arrivalTiming';
import { DriveSheetPlaceholder } from './DriveSheetPlaceholder';
import { RecenterChip } from './RecenterChip';
import { RoadAheadStrip } from './RoadAheadStrip';
import { TripProgressHeader } from './TripProgressHeader';

interface RunSession {
  tripId: string;
  run: TripRun;
  fix: LatLon;
}

export function InTripView() {
  const following = useAppStore((s) => s.inTripFollowing);
  const setNavFrame = useAppStore((s) => s.setNavFrame);
  const setFollowing = useAppStore((s) => s.setInTripFollowing);
  const exitTripView = useAppStore((s) => s.exitTripView);
  const system = useAppStore((s) => s.unitSystem);
  const { isBanned } = useBannedFilter();

  const trip = useInTripTrip();
  const tripId = trip?.id ?? null;
  const live = useLiveLocation(true);
  useWakeLock(true);

  useEffect(() => {
    if (live.coord) {
      setNavFrame({ coord: live.coord, headingDeg: live.headingDeg, speedMps: live.speedMps });
    }
  }, [live.coord, live.headingDeg, live.speedMps, setNavFrame]);

  useEscapeKey(true, exitTripView);

  const plan = useTripPlan(trip);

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
        return { tripId, run: startRun(orderedStopList, coord), fix: coord };
      }
      if (prev.fix === coord) return prev;
      const run = applyFix(prev.run, orderedStopList, { coord, accuracyM: live.accuracyM });
      return run === prev.run ? prev : { tripId, run, fix: coord };
    });
  }, [tripId, orderedStopList, live.coord, live.accuracyM]);

  const stepCursor = useCallback((step: (run: TripRun) => TripRun) => {
    setSession((prev) => (prev === null ? prev : { ...prev, run: step(prev.run) }));
  }, []);

  const run = session !== null && session.tripId === tripId ? session.run : null;

  const anchor: LatLon | null = trip?.origin
    ? { lat: trip.origin.lat, lon: trip.origin.lon }
    : live.coord;
  const chain: LatLon[] = anchor
    ? [anchor, ...orderedStopList.map((s) => ({ lat: s.place.lat, lon: s.place.lon }))]
    : [];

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

  const etaMinutes = estimateEtaMinutes(distanceToNextKm, live.speedMps);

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

  const now = new Date();
  const sunGlare =
    live.coord !== null && headingForAhead !== null
      ? sunGlareAhead(live.coord, headingForAhead, now)
      : false;

  const afterSunset = arrivesAfterSunset({
    arrivalIsDay: arrivalHour?.isDay ?? null,
    etaMinutes,
    sunsetClock: insight?.sunset ?? null,
    now,
  });

  const arrivalClock = etaMinutes !== null ? addMinutesToClock(now, etaMinutes) : null;

  const locating = live.coord === null && (live.status === 'locating' || live.status === 'idle');
  const blockedMessage =
    live.coord === null
      ? locating
        ? 'Locating you...'
        : (live.error ?? 'Location unavailable')
      : stopCount === 0
        ? 'No stops to drive to on this trip.'
        : null;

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
