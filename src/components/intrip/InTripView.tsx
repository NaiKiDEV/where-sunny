import { useEffect } from 'react';
import { haversineKm } from '../../core/geo';
import { sunGlareAhead } from '../../core/sun/solarPosition';
import { orderedStops } from '../../core/trip/trip';
import { tripProgress } from '../../core/trip/progress';
import type { LatLon } from '../../core/types';
import { useLiveLocation } from '../../hooks/useLiveLocation';
import { useRouteAhead } from '../../hooks/useRouteAhead';
import { useTripPlan } from '../../hooks/useTripPlan';
import { useWakeLock } from '../../hooks/useWakeLock';
import { useAppStore } from '../../state/store';
import { ArrivalCard } from './ArrivalCard';
import { RecenterChip } from './RecenterChip';
import { RoadAheadStrip } from './RoadAheadStrip';
import { TripProgressHeader } from './TripProgressHeader';

/** Beyond this perpendicular distance from the planned route we call it off-route. */
const OFF_ROUTE_KM = 10;
/** Within this distance of the last stop, the trip is done. */
const ARRIVAL_KM = 1.5;
/** Below this speed (m/s ~ 3.6 km/h) we don't trust a moving ETA. */
const MIN_ETA_SPEED_MPS = 1;
const MINUTES_PER_DAY = 24 * 60;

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
 * The In-Trip ("follow-me") surface. Owns the live-location stream and the wake
 * lock, derives progress along the planned route, and lays the heads-up chrome
 * over the follow map (which MapView drives from the nav frame this pushes to the
 * store). The container itself is click-through; only the chrome takes pointer
 * events, so the map stays draggable underneath.
 */
export function InTripView() {
  const trips = useAppStore((s) => s.trips);
  const inTripTripId = useAppStore((s) => s.inTripTripId);
  const following = useAppStore((s) => s.inTripFollowing);
  const setNavFrame = useAppStore((s) => s.setNavFrame);
  const setFollowing = useAppStore((s) => s.setInTripFollowing);
  const exitTripView = useAppStore((s) => s.exitTripView);

  const trip = trips.find((t) => t.id === inTripTripId) ?? null;
  const live = useLiveLocation(true);
  useWakeLock(true);

  // Feed each fix to the store so MapView's follow camera and heading puck track it.
  useEffect(() => {
    if (live.coord) {
      setNavFrame({ coord: live.coord, headingDeg: live.headingDeg, speedMps: live.speedMps });
    }
  }, [live.coord, live.headingDeg, live.speedMps, setNavFrame]);

  const plan = useTripPlan(trip);

  const orderedStopList = trip ? orderedStops(trip) : [];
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

  const progress = live.coord && chain.length >= 2 ? tripProgress(live.coord, chain) : null;

  // Vertex 0 is the anchor; stops start at vertex 1, so stop index = nextVertexIndex - 1.
  const rawNextIdx = progress ? Math.max(0, progress.nextVertexIndex - 1) : 0;
  const nextIdx = Math.min(rawNextIdx, Math.max(0, orderedStopList.length - 1));
  const nextStop = orderedStopList[nextIdx] ?? null;
  const insight = nextStop ? plan.byKey.get(nextStop.placeKey) ?? null : null;

  const distanceToNextKm =
    progress?.distanceToNextKm ??
    (live.coord && nextStop ? haversineKm(live.coord, nextStop.place) : null);
  const headingForAhead = live.headingDeg ?? progress?.bearingToNextDeg ?? null;
  const offRoute = progress ? progress.offRouteKm > OFF_ROUTE_KM : false;
  const legFraction =
    progress && progress.legKm > 0 ? Math.min(1, progress.alongLegKm / progress.legKm) : null;

  // Rough ETA from recent speed; deliberately approximate (no routing).
  const etaMinutes =
    distanceToNextKm !== null && live.speedMps && live.speedMps > MIN_ETA_SPEED_MPS
      ? Math.round((distanceToNextKm * 1000) / live.speedMps / 60)
      : null;

  const nextStopCoord: LatLon | null = nextStop
    ? { lat: nextStop.place.lat, lon: nextStop.place.lon }
    : null;
  const { flags: roadFlags, arrivalHour, tempTrend } = useRouteAhead({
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
  // Trip context: a peek at the stop after next, and how far to the final one.
  const afterNextName = orderedStopList[nextIdx + 1]?.place.name ?? null;
  const remainingKm = (() => {
    if (!progress) return null;
    let km = progress.distanceToNextKm;
    for (let i = progress.nextVertexIndex; i < chain.length - 1; i++) {
      km += haversineKm(chain[i], chain[i + 1]);
    }
    return km;
  })();

  const locating = live.coord === null && (live.status === 'locating' || live.status === 'idle');
  const statusMessage = live.coord === null ? (locating ? 'Locating you…' : live.error) : null;
  const atFinalStop =
    nextStop !== null &&
    nextIdx === orderedStopList.length - 1 &&
    distanceToNextKm !== null &&
    distanceToNextKm <= ARRIVAL_KM;

  return (
    <div className="intrip">
      <TripProgressHeader
        tripName={trip?.name ?? 'Trip'}
        stopNumber={nextIdx + 1}
        stopCount={orderedStopList.length}
        offRoute={offRoute}
        onExit={exitTripView}
      />
      <div className="intrip-foot">
        <RecenterChip
          visible={!following && live.status === 'tracking'}
          onRecenter={() => setFollowing(true)}
        />
        <div className="intrip-bottom">
          {statusMessage ? (
            <p className="intrip-status" role="status">
              {statusMessage}
            </p>
          ) : atFinalStop && nextStop ? (
            <div className="intrip-arrived" role="status">
              <p className="intrip-arrived-text">You've arrived at {nextStop.place.name}</p>
              <button type="button" className="intrip-recenter" onClick={exitTripView}>
                End trip view
              </button>
            </div>
          ) : (
            <>
              <RoadAheadStrip flags={roadFlags} glare={sunGlare} tempTrend={tempTrend} />
              {nextStop && (
                <ArrivalCard
                  stop={nextStop}
                  insight={insight}
                  arrivalHour={arrivalHour}
                  distanceKm={distanceToNextKm}
                  etaMinutes={etaMinutes}
                  arrivalClock={arrivalClock}
                  afterSunset={afterSunset}
                  legFraction={legFraction}
                  afterNextName={afterNextName}
                  remainingKm={remainingKm}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
