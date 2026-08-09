import { bearingBetween, haversineKm } from '../geo';
import type { LatLon } from '../types';

const EARTH_RADIUS_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;

export interface TripProgress {
  
  legIndex: number;
  
  projected: LatLon;
  
  alongLegKm: number;
  
  legKm: number;
  
  distanceToNextKm: number;
  
  directDistanceToNextKm: number;
  
  nextVertexIndex: number;
  
  bearingToNextDeg: number;
  
  offRouteKm: number;
}


export function tripProgress(live: LatLon, chain: LatLon[], minLegIndex = 0): TripProgress | null {
  if (chain.length < 2) return null;
  const firstLeg = Math.min(Math.max(0, Math.floor(minLegIndex)), chain.length - 2);

  let best: TripProgress | null = null;
  for (let i = firstLeg; i < chain.length - 1; i++) {
    const a = chain[i];
    const b = chain[i + 1];
    
    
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
