import { useQuery } from '@tanstack/react-query';
import { fetchClimateNormals, type ClimateNormals } from '../core/climate/normals';
import type { LatLon } from '../core/types';

export interface ClimateNormalsResult {
  normals: ClimateNormals | undefined;
  isLoading: boolean;
  isError: boolean;
}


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
