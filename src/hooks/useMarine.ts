import { useQuery } from '@tanstack/react-query';
import {
  fetchMarineDaily,
  isLikelyCoastal,
  type MarineDay,
  type SeaLevelHour,
} from '../core/marine/marine';
import type { Place } from '../core/types';

const HOUR_MS = 60 * 60 * 1000;
const STALE_MS = 6 * HOUR_MS;
const GC_MS = 24 * HOUR_MS;

export interface MarineResult {
  days: MarineDay[] | null;
  seaLevels?: SeaLevelHour[];
  isLoading: boolean;
  isError: boolean;
}

export function useMarine(place: Place | null): MarineResult {
  const eligible = !!place && isLikelyCoastal(place);
  const query = useQuery({
    queryKey: ['marine', place?.lat.toFixed(2), place?.lon.toFixed(2)],
    enabled: eligible,
    staleTime: STALE_MS,
    gcTime: GC_MS,
    queryFn: () => fetchMarineDaily(place!, { includeSeaLevel: true }),
  });

  return {
    days: query.data ?? null,
    seaLevels: query.data?.seaLevels,
    isLoading: eligible && query.isLoading,
    isError: eligible && query.isError,
  };
}
