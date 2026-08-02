import { haversineKm } from '../geo';
import type { LatLon } from '../types';
import { tripProgress, type TripProgress } from './progress';
import { currentStop, isTripComplete, type TripRun } from './run';
import type { TripStop } from './trip';

/** Beyond this perpendicular distance from the planned route we call it off-route. */
export const OFF_ROUTE_KM = 10;

/**
 * Everything the In-Trip HUD derives from: the run, the itinerary, and one fix.
 *
 * `chain` is `[originAnchor, ...stops]`, so chain vertex 0 is the anchor and the
 * leg leading to ordered stop N is leg N. That offset is what lets the run cursor
 * be passed straight through as `tripProgress`'s `minLegIndex`, and it is the only
 * reason the projection's `nextVertexIndex - 1` is comparable to the cursor at all.
 *
 * The projection is computed in here rather than accepted as an argument: it has
 * to be built with `minLegIndex = run.cursor` for that comparison to mean
 * anything, and a caller that passed one built any other way would silently
 * defeat the guard in {@link distanceToCursorStopKm}.
 */
export interface TripHudInput {
  /** Null for the frames before the first fix has seeded a run. */
  run: TripRun | null;
  /** Ordered, ban-filtered stops - the same list the run was folded against. */
  stops: readonly TripStop[];
  chain: LatLon[];
  live: LatLon | null;
}

/** The derived state of one In-Trip frame. Pure: same inputs, same HUD. */
export interface TripHud {
  /** Index of the stop being driven toward; 0 before the run is seeded. */
  cursor: number;
  stopCount: number;
  /** 1-based "Stop N of M", clamped so an exhausted cursor cannot overrun M. */
  stopNumber: number;
  nextStop: TripStop | null;
  finalStopName: string | null;
  /** The stop after next, for a peek at what follows. */
  afterNextName: string | null;
  /** The cursor is past the end: every stop was either arrived at or skipped. */
  noStopsLeft: boolean;
  /** Latched arrival at the final stop - only ever true on a genuine arrival. */
  tripComplete: boolean;
  /** True great-circle km to the cursor stop, never a projected distance. */
  distanceToNextKm: number | null;
  /** Straight-line km left in the whole trip, from here through the last stop. */
  remainingKm: number | null;
  /** How far along the current leg, 0..1, or null with no projection. */
  legFraction: number | null;
  offRoute: boolean;
  /** The projection itself, for callers that need its bearing. */
  progress: TripProgress | null;
}

/**
 * True great-circle distance to the stop the run is driving toward.
 *
 * `progress.directDistanceToNextKm` measures whichever vertex the *projection*
 * picked, and that is the cursor stop only while `nextVertexIndex - 1 === cursor`.
 * Even with `minLegIndex` set, a loop can legitimately snap the projection onto a
 * later leg - stand at home, which is also the last stop, and the closing leg is
 * the best perpendicular fit. The projected vertex is then the wrong stop: it
 * reports ~0 km to home while the driver is still heading for stop 1, which is the
 * "trip finished instantly" bug wearing a different hat. So anything short of an
 * exact cursor match falls back to a haversine against the cursor stop.
 *
 * Never `progress.distanceToNextKm` either: that is measured from the projection
 * rather than the live position and clamps to 0 at a segment end, so it can read
 * 0.00 km from 15 km away.
 */
function distanceToCursorStopKm(
  live: LatLon | null,
  cursorStop: TripStop | null,
  progress: TripProgress | null,
  cursor: number,
): number | null {
  if (live === null || cursorStop === null) return null;
  if (progress !== null && progress.nextVertexIndex - 1 === cursor) {
    return progress.directDistanceToNextKm;
  }
  return haversineKm(live, cursorStop.place);
}

/** Distance to the cursor stop plus every chain leg still to be driven after it. */
function remainingChainKm(
  distanceToNextKm: number | null,
  chain: LatLon[],
  cursor: number,
): number | null {
  if (distanceToNextKm === null) return null;
  let km = distanceToNextKm;
  // Vertex cursor + 1 is the cursor stop, so the legs still to drive start there.
  for (let i = cursor + 1; i < chain.length - 1; i++) {
    km += haversineKm(chain[i], chain[i + 1]);
  }
  return km;
}

/**
 * Turn one In-Trip frame into the numbers the HUD shows. Everything here is
 * derived from the latched run rather than from geometry alone: the old
 * distance-only test declared the trip finished from 35 of 120 realistic fixes
 * taken while parked on the driveway of a loop trip.
 */
export function deriveTripHud({ run, stops, chain, live }: TripHudInput): TripHud {
  const cursor = run?.cursor ?? 0;
  const stopCount = stops.length;
  const progress = live !== null ? tripProgress(live, chain, cursor) : null;

  // Falls back to the first stop for the single frame between the first fix
  // landing and the effect seeding the run, so the HUD does not blink empty.
  const nextStop = run !== null ? currentStop(run, stops) : (stops[0] ?? null);
  const distanceToNextKm = distanceToCursorStopKm(live, nextStop, progress, cursor);

  return {
    cursor,
    stopCount,
    stopNumber: Math.min(cursor + 1, Math.max(stopCount, 1)),
    nextStop,
    finalStopName: stops[stopCount - 1]?.place.name ?? null,
    afterNextName: stops[cursor + 1]?.place.name ?? null,
    noStopsLeft: run !== null && stopCount > 0 && nextStop === null,
    tripComplete: run !== null && isTripComplete(run, stops),
    distanceToNextKm,
    remainingKm: remainingChainKm(distanceToNextKm, chain, cursor),
    // The projected distance keeps exactly one job: how far along this leg we are.
    legFraction:
      progress !== null && progress.legKm > 0
        ? Math.min(1, progress.alongLegKm / progress.legKm)
        : null,
    offRoute: progress !== null && progress.offRouteKm > OFF_ROUTE_KM,
    progress,
  };
}
