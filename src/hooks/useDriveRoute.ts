import { useQuery } from '@tanstack/react-query';
import {
  driveCoordKey,
  fetchDriveRoute,
  isWithinDriveRange,
  type DriveRoute,
  type RouteGeometry,
} from '../core/routing/osrm';
import type { LatLon } from '../core/types';

export interface DriveRouteResult {
  route: DriveRoute | null;
  geometry: RouteGeometry | null;
  isLoading: boolean;
  isError: boolean;
}

export function useDriveRoute(coords: LatLon[] | null): DriveRouteResult {
  const enabled = !!coords && isWithinDriveRange(coords);
  const query = useQuery({
    queryKey: ['drive-route', enabled ? driveCoordKey(coords!) : null],
    enabled,
    staleTime: Infinity,
    queryFn: () => fetchDriveRoute(coords!),
  });

  return {
    route: query.data ?? null,
    geometry: query.data?.geometry ?? null,
    isLoading: enabled && query.isLoading,
    isError: enabled && query.isError,
  };
}
