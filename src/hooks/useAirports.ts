import { useQuery } from '@tanstack/react-query';
import { fetchAirports } from '../core/airports/loadAirports';
import type { Airport } from '../core/airports/types';
import { useAppStore } from '../state/store';

const EMPTY: Airport[] = [];

export interface AirportsResult {
  airports: Airport[];
  isLoading: boolean;
}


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
