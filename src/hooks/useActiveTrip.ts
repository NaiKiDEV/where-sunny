import type { Trip } from '../core/trip/trip';
import { useAppStore } from '../state/store';

export function useActiveTrip(): Trip | null {
  return useAppStore((s) => s.trips.find((t) => t.id === s.activeTripId) ?? null);
}

export function useInTripTrip(): Trip | null {
  return useAppStore((s) => s.trips.find((t) => t.id === s.inTripTripId) ?? null);
}
