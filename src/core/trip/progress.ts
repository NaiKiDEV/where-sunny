import { bearingBetween, haversineKm } from '../geo';
import type { LatLon } from '../types';

const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;

export interface TripProgress {
  /** 0-based index of the chain segment the live position projects onto. */
  legIndex: number;
  /** Closest point on that segment (linear interpolation of the two vertices). */
  projected: LatLon;
  /** Distance from the segment start vertex to `projected`, km. */
  alongLegKm: number;
  /** Total length of the segment, km. */
  legKm: number;
  /**
   * Remaining distance along the segment from `projected` to the next vertex, km.
   * This is a *projected* distance: it goes to 0 whenever the projection clamps to
   * the segment end, however far off-route the live position actually is. Use it
   * for the leg progress bar only - never for arrival tests or ETA.
   */
  distanceToNextKm: number;
  /** True great-circle distance from the live position to the next vertex, km. */
  directDistanceToNextKm: number;
  /** Index into `chain` of the vertex being approached (= legIndex + 1). */
  nextVertexIndex: number;
  /** Bearing from `projected` to the next vertex, degrees clockwise from north. */
  bearingToNextDeg: number;
  /** Perpendicular distance from the live position to the chosen segment, km (how far off-route). */
  offRouteKm: number;
}

/**
 * Project `live` onto the polyline `chain`, choosing the segment with the smallest
 * perpendicular distance. Returns null when the chain has fewer than 2 points.
 *
 * `minLegIndex` restricts the search to that segment and later. Without it a loop
 * whose last leg returns to the start, a retrace, or simply passing near a later
 * stop all snap the projection onto a leg the driver has not reached yet, which
 * reads as "almost there" (or "arrived") at the wrong stop. Callers driving a
 * TripRun pass `run.cursor` (chain vertex 0 is the origin anchor, so the leg
 * leading to ordered stop N is leg N).
 */
export function tripProgress(live: LatLon, chain: LatLon[], minLegIndex = 0): TripProgress | null {
  if (chain.length < 2) return null;
  const firstLeg = Math.min(Math.max(0, Math.floor(minLegIndex)), chain.length - 2);

  let best: TripProgress | null = null;
  for (let i = firstLeg; i < chain.length - 1; i++) {
    const a = chain[i];
    const b = chain[i + 1];
    // Equirectangular projection to local planar km relative to A - accurate at
    // driving scale and cheap enough to run per segment on every fix.
    const cosLat = Math.cos(a.lat * DEG_TO_RAD);
    const bx = (b.lon - a.lon) * DEG_TO_RAD * cosLat * EARTH_RADIUS_KM;
    const by = (b.lat - a.lat) * DEG_TO_RAD * EARTH_RADIUS_KM;
    const lx = (live.lon - a.lon) * DEG_TO_RAD * cosLat * EARTH_RADIUS_KM;
    const ly = (live.lat - a.lat) * DEG_TO_RAD * EARTH_RADIUS_KM;

    const lenSq = bx * bx + by * by;
    const t = lenSq > 0 ? Math.min(1, Math.max(0, (lx * bx + ly * by) / lenSq)) : 0;

    const projected: LatLon = {
      lat: a.lat + (b.lat - a.lat) * t,
      lon: a.lon + (b.lon - a.lon) * t,
    };
    const legKm = haversineKm(a, b);
    const offRouteKm = haversineKm(live, projected);

    if (best === null || offRouteKm < best.offRouteKm) {
      best = {
        legIndex: i,
        projected,
        alongLegKm: t * legKm,
        legKm,
        distanceToNextKm: (1 - t) * legKm,
        directDistanceToNextKm: haversineKm(live, b),
        nextVertexIndex: i + 1,
        bearingToNextDeg: bearingBetween(projected, b),
        offRouteKm,
      };
    }
  }
  return best;
}
