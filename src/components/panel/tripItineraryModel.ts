import { haversineKm } from '../../core/geo';
import { buildBookingUrl } from '../../core/lodging/stayLinks';
import type { DriveLeg } from '../../core/routing/osrm';
import { addIsoDays } from '../../core/scoring/window';
import { stopDay, type Trip, type TripStop } from '../../core/trip/trip';
import type { LatLon } from '../../core/types';
import type { StopInsight } from '../../hooks/useTripPlan';
import {
  countryDisplayName,
  formatDateRangeCompact,
  formatSunHours,
  formatTemp,
  type TempUnit,
} from '../../lib/format';

const BETTER_DAY_MARGIN = 12;

export function dayAvgScore(stops: TripStop[], byKey: Map<string, StopInsight>): number | null {
  const scores: number[] = [];
  for (const stop of stops) {
    const plan = byKey.get(stop.placeKey)?.plan;
    if (plan?.forecast && !plan.beyondHorizon) scores.push(plan.forecast.score);
  }
  return scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
}

export interface StopCardInfo {
  meta: string;
  score: number;
  betterElsewhere: boolean;
}

export function stopCardInfo(insight: StopInsight | undefined, unit: TempUnit): StopCardInfo {
  const forecast = insight?.plan.forecast;
  if (!insight || !forecast || insight.plan.beyondHorizon) {
    return { meta: 'No forecast yet', score: 0, betterElsewhere: false };
  }
  const { best, assignedDate } = insight.plan;
  const parts = [
    `${formatSunHours(forecast.sunshineDuration)} sun`,
    formatTemp(forecast.tempMax, unit),
  ];
  if (insight.sunset) parts.push(`sets ${insight.sunset}`);
  if (insight.seaTempC !== undefined) parts.push(`sea ${formatTemp(insight.seaTempC, unit)}`);
  const betterElsewhere =
    !!best && best.date !== assignedDate && best.score - forecast.score >= BETTER_DAY_MARGIN;
  return { meta: parts.join(' · '), score: forecast.score, betterElsewhere };
}

export function stopCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'stop' : 'stops'}`;
}

export function tripDayDate(dates: string[], day: number): string {
  return dates.length > 0 ? addIsoDays(dates[0], day - 1) : '';
}

export function isBeyondHorizon(dates: string[], day: number): boolean {
  return dates.length > 0 && day > dates.length;
}

export function tripDateRangeText(dates: string[], dayCount: number): string | null {
  if (dayCount <= 0 || dates.length === 0) return null;
  return formatDateRangeCompact({
    start: tripDayDate(dates, 1),
    end: tripDayDate(dates, dayCount),
  });
}

export function itineraryHeaderMeta(
  trip: Trip,
  dateRangeText: string | null,
  isLoading: boolean,
): string {
  return [
    trip.origin ? `From ${trip.origin.label}` : null,
    dateRangeText,
    trip.stops.length > 0 ? stopCountLabel(trip.stops.length) : null,
    isLoading ? 'planning...' : null,
  ]
    .filter((part): part is string => !!part)
    .join(' · ');
}

export function populatedDays(ordered: TripStop[], dayCount: number): number[] {
  return Array.from({ length: dayCount }, (_, i) => i + 1).filter((day) =>
    ordered.some((stop) => stopDay(stop) === day),
  );
}

export function legKmByStopKey(
  origin: LatLon | undefined,
  ordered: TripStop[],
): Map<string, number | null> {
  const legs = new Map<string, number | null>();
  ordered.forEach((stop, i) => {
    const prev = i === 0 ? origin : ordered[i - 1].place;
    legs.set(stop.placeKey, prev ? haversineKm(prev, stop.place) : null);
  });
  return legs;
}

export function totalLegKm(legs: Map<string, number | null>, ordered: TripStop[]): number {
  return ordered.reduce((sum, stop) => sum + (legs.get(stop.placeKey) ?? 0), 0);
}

export function driveChain(origin: LatLon | undefined, ordered: TripStop[]): LatLon[] {
  const stopCoords = ordered.map((stop) => ({ lat: stop.place.lat, lon: stop.place.lon }));
  return origin ? [{ lat: origin.lat, lon: origin.lon }, ...stopCoords] : stopCoords;
}

export function driveLegsByStopKey(
  legs: DriveLeg[] | undefined,
  hasOrigin: boolean,
  ordered: TripStop[],
): Map<string, DriveLeg> {
  const byKey = new Map<string, DriveLeg>();
  legs?.forEach((leg, i) => {
    const stop = hasOrigin ? ordered[i] : ordered[i + 1];
    if (stop) byKey.set(stop.placeKey, leg);
  });
  return byKey;
}

export function stayUrlsByStopKey(
  ordered: TripStop[],
  dates: string[],
  currency: string,
): Map<string, string> {
  const urls = new Map<string, string>();
  ordered.forEach((stop, i) => {
    const day = stopDay(stop);
    const checkIn = tripDayDate(dates, day);
    if (!checkIn) return;
    const nextDay = ordered
      .slice(i + 1)
      .map(stopDay)
      .find((d) => d > day);
    const checkOut = tripDayDate(dates, nextDay ?? day + 1);
    try {
      urls.set(
        stop.placeKey,
        buildBookingUrl({
          placeName: stop.place.name,
          countryName: countryDisplayName(stop.place),
          checkIn,
          checkOut,
          currency,
        }),
      );
    } catch {}
  });
  return urls;
}
