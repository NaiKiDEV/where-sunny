import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { scoreDays } from '../core/scoring/score';
import { planTrip, type StopPlan } from '../core/trip/schedule';
import type { Trip } from '../core/trip/trip';
import { fetchSeaTemps, fetchTripForecasts } from '../core/trip/tripForecast';
import { formatClock } from '../lib/format';
import { useAppStore } from '../state/store';
import { forecastQueryKey } from './forecastKeys';
import { useTravelDates } from './useTravelDates';

export interface StopInsight {
  plan: StopPlan;
  sunrise?: string; // clock on the assigned day
  sunset?: string;
  seaTempC?: number;
}

export interface TripPlan {
  byKey: Map<string, StopInsight>;
  isLoading: boolean;
  error: Error | null;
}

/**
 * Forecast + timings + sea context for every stop on a trip. One batched daily
 * request (with sunrise/sunset) and one marine request, cached like every other
 * forecast. Scored client-side against the active comfort preset.
 */
export function useTripPlan(trip: Trip | null): TripPlan {
  const comfort = useAppStore((s) => s.comfort);
  const stops = trip?.stops ?? [];
  const keyPart = stops.map((s) => s.placeKey).join(',');
  // Elevation rides along so fetchSeaTemps can skip inland stops entirely
  // rather than spending a request to be told there is no sea.
  const coords = stops.map((s) => ({
    lat: s.place.lat,
    lon: s.place.lon,
    elevation: s.place.elevation,
  }));

  // 'week' is the legacy scheduling span, kept as the fallback so a trip built
  // before the user ever picked dates still schedules exactly as it did.
  const { dates, forecastDays } = useTravelDates('week');

  const forecastQuery = useQuery({
    queryKey: forecastQueryKey('trip-forecast', [keyPart], forecastDays),
    enabled: stops.length > 0,
    queryFn: () => fetchTripForecasts(coords, { days: forecastDays }),
  });

  // Sea temperature is a separate, horizon-independent probe - no day count here.
  const seaQuery = useQuery({
    queryKey: ['trip-sea', keyPart],
    enabled: stops.length > 0,
    queryFn: () => fetchSeaTemps(coords),
  });

  const byKey = useMemo(() => {
    const map = new Map<string, StopInsight>();
    if (!forecastQuery.data) return map;
    const scoredByStop = forecastQuery.data.map((f) => scoreDays(f.days, comfort));
    const plans = planTrip(stops, scoredByStop, dates);
    plans.forEach((plan, i) => {
      const forecast = forecastQuery.data![i];
      // The elevation gate now lives in fetchSeaTemps, so a reading here is
      // already from a stop low enough to plausibly be its own coast.
      const sea = seaQuery.data?.[i];
      map.set(plan.placeKey, {
        plan,
        sunrise: forecast ? formatClock(forecast.sunrise[plan.dayIndex] ?? '') : undefined,
        sunset: forecast ? formatClock(forecast.sunset[plan.dayIndex] ?? '') : undefined,
        seaTempC: typeof sea === 'number' ? sea : undefined,
      });
    });
    return map;
    // stops is derived from keyPart; depending on keyPart keeps this stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecastQuery.data, seaQuery.data, comfort, dates, keyPart]);

  return {
    byKey,
    isLoading: stops.length > 0 && forecastQuery.isLoading,
    error: (forecastQuery.error as Error | null) ?? null,
  };
}
