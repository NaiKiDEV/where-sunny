import { useQuery } from '@tanstack/react-query';
import { fetchGuide, type DestinationGuide } from '../core/guide/destinationGuide';
import type { Place } from '../core/types';




const HOUR_MS = 60 * 60 * 1000;
const STALE_MS = 24 * HOUR_MS;
const GC_MS = 24 * HOUR_MS;

export interface DestinationGuideResult {
  guide: DestinationGuide | null;
  isLoading: boolean;
}


export function useDestinationGuide(place: Place | null): DestinationGuideResult {
  const enabled = !!place && place.kind !== 'airport';

  
  
  
  
  const query = useQuery({
    queryKey: ['guide', place?.key, place?.lat.toFixed(2), place?.lon.toFixed(2)],
    enabled,
    staleTime: STALE_MS,
    gcTime: GC_MS,
    queryFn: () => fetchGuide(place!),
  });

  return {
    guide: query.data ?? null,
    isLoading: enabled && query.isLoading,
  };
}
