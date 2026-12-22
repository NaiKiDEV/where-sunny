import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { scoreDays } from '../core/scoring/score';
import { planTrip, type StopPlan } from '../core/trip/schedule';
import { stopDay, type Trip } from '../core/trip/trip';
import { fetchSeaTemps, fetchTripForecasts } from '../core/trip/tripForecast';
import { formatClock } from '../lib/format';
import { useAppStore } from '../state/store';
import { forecastQueryKey } from './forecastKeys';
import { useTravelDates } from './useTravelDates';

export interface StopInsight {
  plan: StopPlan;
  sunrise?: string;
  sunset?: string;
  seaTempC?: number;
}

export interface TripPlan {
  byKey: Map<string, StopInsight>;
  isLoading: boolean;
  error: Error | null;
}

export function useTripPlan(trip: Trip | null): TripPlan {
  const comfort = useAppStore((s) => s.comfort);
  const stops = trip?.stops ?? [];
  const keyPart = stops.map((s) => s.placeKey).join(',');
  const dayPart = stops.map(stopDay).join(',');
  const coords = stops.map((s) => ({
    lat: s.place.lat,
    lon: s.place.lon,
    elevation: s.place.elevation,
  }));

  const { dates, forecastDays } = useTravelDates('week');

  const forecastQuery = useQuery({
    queryKey: forecastQueryKey('trip-forecast', [keyPart], forecastDays),
    enabled: stops.length > 0,
    queryFn: () => fetchTripForecasts(coords, { days: forecastDays }),
  });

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
      const sea = seaQuery.data?.[i];
      map.set(plan.placeKey, {
        plan,
        sunrise: forecast ? formatClock(forecast.sunrise[plan.dayIndex] ?? '') : undefined,
        sunset: forecast ? formatClock(forecast.sunset[plan.dayIndex] ?? '') : undefined,
        seaTempC: typeof sea === 'number' ? sea : undefined,
      });
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forecastQuery.data, seaQuery.data, comfort, dates, keyPart, dayPart]);

  return {
    byKey,
    isLoading: stops.length > 0 && forecastQuery.isLoading,
    error: (forecastQuery.error as Error | null) ?? null,
  };
}
