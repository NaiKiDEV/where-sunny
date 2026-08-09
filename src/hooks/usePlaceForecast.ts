import { useQuery } from '@tanstack/react-query';
import type { LatLon, PlaceForecast } from '../core/types';
import { fetchPlaceForecast, MAX_FORECAST_DAYS } from '../core/weather/openMeteo';

const HOUR_MS = 60 * 60 * 1000;
const STALE_MS = HOUR_MS;
const GC_MS = 24 * HOUR_MS;

export interface PlaceForecastResult {
  forecast: PlaceForecast | null;
  isLoading: boolean;
  isError: boolean;
}

export function usePlaceForecast(coords: LatLon | null): PlaceForecastResult {
  const query = useQuery({
    queryKey: ['placeForecast', coords?.lat.toFixed(2), coords?.lon.toFixed(2)],
    enabled: !!coords,
    staleTime: STALE_MS,
    gcTime: GC_MS,
    queryFn: () => fetchPlaceForecast(coords!, { forecastDays: MAX_FORECAST_DAYS }),
  });

  return {
    forecast: query.data ?? null,
    isLoading: !!coords && query.isLoading,
    isError: !!coords && query.isError,
  };
}
