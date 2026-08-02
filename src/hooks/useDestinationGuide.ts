import { useQuery } from '@tanstack/react-query';
import { fetchGuide, type DestinationGuide } from '../core/guide/destinationGuide';
import type { Place } from '../core/types';

// A destination's intro is effectively static; cache generously and key by the
// place key so re-opening the same detail reuses one fetch (2 network calls
// typical, 4 worst case - see fetchGuide).
const HOUR_MS = 60 * 60 * 1000;
const STALE_MS = 24 * HOUR_MS;
const GC_MS = 24 * HOUR_MS;

export interface DestinationGuideResult {
  guide: DestinationGuide | null;
  isLoading: boolean;
}

/**
 * Traveler-oriented intro (Wikivoyage, Wikipedia fallback) for a place. Lazy
 * per detail view, mirroring useNearbyPoi. Airports never fetch - the blurb
 * describes destinations, not infrastructure - and errors surface as a null
 * guide so the section degrades silently.
 */
export function useDestinationGuide(place: Place | null): DestinationGuideResult {
  const enabled = !!place && place.kind !== 'airport';

  // Coordinates are part of the key, not decoration: `place.key` is a `c{index}`
  // minted by array position in the bundled city list, so a dataset rebuild can
  // point the same key at a different city. Without them a persisted guide
  // would resurface under the wrong place after an update.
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
