import { useQuery } from '@tanstack/react-query';
import { fetchAirports } from '../core/airports/loadAirports';
import type { Airport } from '../core/airports/types';
import { useAppStore } from '../state/store';

const EMPTY: Airport[] = [];

export interface AirportsResult {
  airports: Airport[];
  isLoading: boolean;
}

/**
 * True once something on screen actually needs the airport list: the flight
 * tier's map layer, the airport/flight search modes, or an open place detail
 * (FlightLinks resolves the nearest IATA airport at both ends).
 */
function useAirportsNeeded(): boolean {
  const tier = useAppStore((s) => s.tier);
  const searchMode = useAppStore((s) => s.searchMode);
  const selectedPlaceKey = useAppStore((s) => s.selectedPlaceKey);
  const previewPlace = useAppStore((s) => s.previewPlace);
  return (
    tier === 'flight' ||
    searchMode === 'airport' ||
    searchMode === 'flights' ||
    selectedPlaceKey !== null ||
    previewPlace !== null
  );
}

/**
 * The bundled airport list. Loaded once and cached forever (like the city
 * dataset); every consumer shares the single query, so the map and the search
 * dialog don't fetch it twice.
 *
 * Deliberately gated: at 209 kB gzipped it used to load on boot alongside
 * cities.json and compete for bandwidth with the first ranked result, even
 * though nothing on a cold first paint can show an airport. The consumers that
 * are always mounted (the map, the search dialog) sit idle until the user does
 * something an airport is part of, then share the one fetch as before.
 */
export function useAirports(): AirportsResult {
  const enabled = useAirportsNeeded();
  const query = useQuery({
    queryKey: ['airports'],
    queryFn: () => fetchAirports(),
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  return { airports: query.data ?? EMPTY, isLoading: enabled && query.isLoading };
}
