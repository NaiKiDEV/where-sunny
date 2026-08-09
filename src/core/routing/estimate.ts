import { haversineKm } from '../geo';
import type { LatLon } from '../types';

const MINUTES_PER_HOUR = 60;

export const ROAD_FACTOR: number = 1.3;

export const ESTIMATED_KMH: number = 80;

export function estimatedDriveKm(a: LatLon, b: LatLon): number {
  return haversineKm(a, b) * ROAD_FACTOR;
}

export function estimatedDriveMinutes(a: LatLon, b: LatLon): number {
  return (estimatedDriveKm(a, b) / ESTIMATED_KMH) * MINUTES_PER_HOUR;
}
