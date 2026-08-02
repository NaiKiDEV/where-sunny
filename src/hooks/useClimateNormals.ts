import { useQuery } from '@tanstack/react-query';
import { fetchClimateNormals, type ClimateNormals } from '../core/climate/normals';
import type { LatLon } from '../core/types';

export interface ClimateNormalsResult {
  normals: ClimateNormals | undefined;
  isLoading: boolean;
  isError: boolean;
}

/**
 * Ten-year climate normals for a coordinate. Keys round to 1 decimal (~11 km)
 * because normals vary slowly - nearby detail opens share one archive fetch.
 * Normals never change, so the query never goes stale, is kept for the session
 * and survives it (persisted - see app/providers).
 *
 * `enabled: false` is a passive read: it never starts the ~115 kB archive
 * fetch, but still returns whatever another consumer (or the restored cache)
 * already put there. Only the surface the user explicitly opened should pay
 * for the request.
 */
export function useClimateNormals(coords: LatLon | null, enabled = true): ClimateNormalsResult {
  const query = useQuery({
    queryKey: ['climate-normals', coords?.lat.toFixed(1), coords?.lon.toFixed(1)],
    enabled: enabled && !!coords,
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: () => fetchClimateNormals(coords!),
  });

  return {
    normals: query.data,
    isLoading: enabled && !!coords && query.isLoading,
    isError: enabled && !!coords && query.isError,
  };
}
