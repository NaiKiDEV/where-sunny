import { isBannedPlace } from '../bannedCountries';
import { haversineKm } from '../geo';
import type { Candidate, LatLon, Place } from '../types';
import type { TierConfig } from './tiers';

const KM_PER_DEG_LAT = 111.32;

export function selectCandidates(cities: Place[], origin: LatLon, tier: TierConfig): Candidate[] {
  const latDelta = tier.radiusKm / KM_PER_DEG_LAT;
  const cosLat = Math.cos((origin.lat * Math.PI) / 180);
  const lonDelta = cosLat > 0.01 ? tier.radiusKm / (KM_PER_DEG_LAT * cosLat) : 360;

  const within: Candidate[] = [];
  for (const place of cities) {
    if (isBannedPlace(place)) continue;
    if (place.population < tier.minPopulation) continue;
    if (Math.abs(place.lat - origin.lat) > latDelta) continue;
    const lonDiff = Math.abs(place.lon - origin.lon);
    if (Math.min(lonDiff, 360 - lonDiff) > lonDelta) continue;

    const distanceKm = haversineKm(origin, place);
    if (distanceKm > tier.radiusKm) continue;

    within.push({ place, distanceKm });
    if (within.length >= tier.maxCandidates) break;
  }
  return within;
}
