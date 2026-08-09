import type { ScoredDay } from '../types';
import { stopDay, type TripStop } from './trip';

export interface StopPlan {
  placeKey: string;
  
  dayIndex: number;
  assignedDate: string; // YYYY-MM-DD
  
  forecast: ScoredDay | null;
  
  best: ScoredDay | null;
  
  beyondHorizon: boolean;
}


export function planTrip(stops: TripStop[], scoredByStop: ScoredDay[][], dates: string[]): StopPlan[] {
  const horizon = Math.max(dates.length, 1);
  return stops.map((stop, i) => {
    const scored = scoredByStop[i] ?? [];
    const requestedIndex = stopDay(stop) - 1;
    const dayIndex = Math.min(requestedIndex, horizon - 1);
    const assignedDate = dates[dayIndex] ?? '';
    const forecast = scored.find((d) => d.date === assignedDate) ?? null;
    const best = scored.reduce<ScoredDay | null>((b, d) => (!b || d.score > b.score ? d : b), null);
    
    
    const beyondHorizon = dates.length > 0 && requestedIndex >= dates.length;
    return { placeKey: stop.placeKey, dayIndex, assignedDate, forecast, best, beyondHorizon };
  });
}
