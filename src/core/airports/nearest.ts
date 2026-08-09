import { haversineKm } from '../geo';
import type { LatLon } from '../types';
import type { Airport } from './types';

export const MAX_FLIGHT_AIRPORT_KM = 300;

export interface AirportDistance {
  airport: Airport;
  distanceKm: number;
}

export function nearestFlightAirport(
  from: LatLon,
  airports: Airport[],
  maxKm = MAX_FLIGHT_AIRPORT_KM,
): AirportDistance | null {
  let best: AirportDistance | null = null;
  for (const airport of airports) {
    if (!airport.iata) continue;
    const distanceKm = haversineKm(from, airport);
    if (distanceKm > maxKm) continue;
    if (!best || distanceKm < best.distanceKm) best = { airport, distanceKm };
  }
  return best;
}
