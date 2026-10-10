import { codeOf } from '../core/bannedCountries';
import { rangeLengthDays, type DateRange } from '../core/dates/range';
import { toLocalIsoDate } from '../core/scoring/window';
import type { LatLon, ScoredPlace } from '../core/types';

const SECONDS_PER_HOUR = 3600;
const MINUTES_PER_HOUR = 60;

export type UnitSystem = 'metric' | 'imperial';

const KM_PER_MILE = 1.609344;
const FEET_PER_METER = 3.28084;
const CM_PER_INCH = 2.54;
const MM_PER_INCH = 25.4;

export function formatDistance(km: number, system: UnitSystem): string {
  const isImperial = system === 'imperial';
  const value = isImperial ? km / KM_PER_MILE : km;
  const suffix = isImperial ? 'mi' : 'km';
  if (value < 1) return `< 1 ${suffix}`;
  return value < 10
    ? `${value.toFixed(1)} ${suffix}`
    : `${Math.round(value).toLocaleString('en-US')} ${suffix}`;
}

export function formatDriveTime(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < MINUTES_PER_HOUR) return `${total} min`;
  const h = Math.floor(total / MINUTES_PER_HOUR);
  const m = total % MINUTES_PER_HOUR;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')} min`;
}

export function formatSunHours(seconds: number): string {
  const hours = seconds / SECONDS_PER_HOUR;
  return hours >= 10 ? `${Math.round(hours)}h` : `${hours.toFixed(1)}h`;
}

export type TempUnit = 'c' | 'f';

export function toDisplayTemp(celsius: number, unit: TempUnit): number {
  return unit === 'f' ? (celsius * 9) / 5 + 32 : celsius;
}

export function formatTempBare(celsius: number, unit: TempUnit): string {
  return `${Math.round(toDisplayTemp(celsius, unit))}°`;
}

export function formatTemp(celsius: number, unit: TempUnit): string {
  return `${formatTempBare(celsius, unit)}${unit === 'f' ? 'F' : 'C'}`;
}

export function formatElevation(meters: number, system: UnitSystem): string {
  const isImperial = system === 'imperial';
  const value = isImperial ? meters * FEET_PER_METER : meters;
  return `${Math.round(value).toLocaleString('en-US')} ${isImperial ? 'ft' : 'm'}`;
}

export function formatWind(kmh: number, system: UnitSystem): string {
  return system === 'imperial'
    ? `${Math.round(kmh / KM_PER_MILE)} mph`
    : `${Math.round(kmh)} km/h`;
}

export function formatSeaHeight(meters: number, system: UnitSystem): string {
  const isImperial = system === 'imperial';
  const value = isImperial ? meters * FEET_PER_METER : meters;
  const suffix = isImperial ? 'ft' : 'm';
  return value < 10 ? `${value.toFixed(1)} ${suffix}` : `${Math.round(value)} ${suffix}`;
}

export function formatSnowDepth(cm: number, system: UnitSystem): string {
  return system === 'imperial' ? `${Math.round(cm / CM_PER_INCH)} in` : `${Math.round(cm)} cm`;
}

export function formatRainAmount(mm: number, system: UnitSystem): string {
  if (system === 'imperial') return `${(mm / MM_PER_INCH).toFixed(2)} in`;
  return mm < 10 ? `${Number(mm.toFixed(1))} mm` : `${Math.round(mm)} mm`;
}

export function formatWetHours(hours: number): string {
  return hours < 1 ? `${Number(hours.toFixed(1))} h` : `${Math.round(hours)} h`;
}

export function formatClock(iso: string): string {
  return iso.length >= 16 ? iso.slice(11, 16) : '';
}

export function uvBand(uv: number): string {
  if (uv < 3) return 'Low';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very high';
  return 'Extreme';
}

let weekdayFormat: Intl.DateTimeFormat | null = null;
let weekdayDateFormat: Intl.DateTimeFormat | null = null;

function formatWeekday(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  weekdayFormat ??= new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  return weekdayFormat.format(new Date(y, m - 1, d));
}

export function shortDayLabel(isoDate: string, now = new Date()): string {
  if (isoDate === toLocalIsoDate(now)) return 'Today';
  return formatWeekday(isoDate);
}

export function dayOfMonth(isoDate: string): number {
  return Number(isoDate.slice(8, 10));
}

export function dayLabel(isoDate: string, now = new Date()): string {
  if (isoDate === toLocalIsoDate(now)) return 'Today';
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (isoDate === toLocalIsoDate(tomorrow)) return 'Tomorrow';
  return formatWeekday(isoDate);
}

export function formatWeekendDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  weekdayDateFormat ??= new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return weekdayDateFormat.format(new Date(y, m - 1, d));
}

let dayMonthFormat: Intl.DateTimeFormat | null = null;
let dayMonthYearFormat: Intl.DateTimeFormat | null = null;

function dayMonthParts(isoDate: string, withYear: boolean): Intl.DateTimeFormatPart[] {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (withYear) {
    dayMonthYearFormat ??= new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return dayMonthYearFormat.formatToParts(date);
  }
  dayMonthFormat ??= new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
  return dayMonthFormat.formatToParts(date);
}

function joinParts(parts: Intl.DateTimeFormatPart[]): string {
  return parts.map((part) => part.value).join('');
}

function dateRangeCompact(range: DateRange, withYear: boolean): string {
  const startYear = Number(range.start.slice(0, 4));
  const endYear = Number(range.end.slice(0, 4));

  if (range.start === range.end) return joinParts(dayMonthParts(range.start, withYear));

  if (range.start.slice(0, 7) === range.end.slice(0, 7)) {
    const startDay = String(Number(range.start.slice(8, 10)));
    return joinParts(
      dayMonthParts(range.end, withYear).map((part) =>
        part.type === 'day' ? { ...part, value: `${startDay}-${part.value}` } : part,
      ),
    );
  }

  const start = joinParts(dayMonthParts(range.start, withYear && startYear !== endYear));
  return `${start} - ${joinParts(dayMonthParts(range.end, withYear))}`;
}

export function formatDateRangeCompact(range: DateRange, now = new Date()): string {
  const startYear = Number(range.start.slice(0, 4));
  const endYear = Number(range.end.slice(0, 4));
  return dateRangeCompact(range, startYear !== now.getFullYear() || endYear !== now.getFullYear());
}

export function formatDayMonthRange(range: DateRange): string {
  return dateRangeCompact(range, false);
}

export function formatNights(range: DateRange): string {
  const nights = rangeLengthDays(range) - 1;
  if (nights < 1) return '1 day';
  return nights === 1 ? '1 night' : `${nights} nights`;
}

export function countryFlag(countryCode: string): string {
  if (!/^[A-Za-z]{2}$/.test(countryCode)) return '';
  return [...countryCode.toUpperCase()]
    .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
    .join('');
}

let regionNames: Intl.DisplayNames | null = null;

export function countryDisplayName(place: {
  country?: string;
  countryCode?: string;
}): string | undefined {
  const code = codeOf(place);
  if (/^[A-Z]{2}$/.test(code)) {
    try {
      regionNames ??= new Intl.DisplayNames('en', { type: 'region' });
      const name = regionNames.of(code);
      if (name && name !== code) return name;
    } catch {
    }
  }
  const raw = place.country?.trim();
  return raw && raw.length > 2 ? raw : undefined;
}

const WEATHER_LABELS: [Set<number>, string][] = [
  [new Set([0]), 'Clear sky'],
  [new Set([1]), 'Mostly clear'],
  [new Set([2]), 'Partly cloudy'],
  [new Set([3]), 'Overcast'],
  [new Set([45, 48]), 'Fog'],
  [new Set([51, 53, 55, 56, 57]), 'Drizzle'],
  [new Set([61, 63, 65, 66, 67]), 'Rain'],
  [new Set([71, 73, 75, 77]), 'Snow'],
  [new Set([80, 81, 82]), 'Rain showers'],
  [new Set([85, 86]), 'Snow showers'],
  [new Set([95, 96, 99]), 'Thunderstorm'],
];

export function describeWeather(code: number): string {
  for (const [codes, label] of WEATHER_LABELS) {
    if (codes.has(code)) return label;
  }
  return 'Cloudy';
}

export function directionsUrl(lat: number, lon: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}

export type TravelMode = 'driving' | 'walking' | 'bicycling' | 'transit';

const MAX_WAYPOINTS = 9;

const MAX_CHAIN_POINTS = MAX_WAYPOINTS + 2;

const COORD_DECIMALS = 6;

export interface TripDirections {
  url: string;
  includedPoints: number;
  droppedPoints: number;
  truncated: boolean;
}

function isRoutablePoint(point: LatLon): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lon) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lon) <= 180
  );
}

function formatCoord(point: LatLon): string {
  const lat = Number(point.lat.toFixed(COORD_DECIMALS));
  const lon = Number(point.lon.toFixed(COORD_DECIMALS));
  return `${lat},${lon}`;
}

export function tripDirectionsUrl(
  chain: LatLon[],
  travelMode: TravelMode = 'driving',
): TripDirections | null {
  if (chain.length < 2 || !chain.every(isRoutablePoint)) return null;

  const used = chain.slice(0, MAX_CHAIN_POINTS);
  const waypoints = used.slice(1, -1).map(formatCoord);
  const params = [
    'api=1',
    `origin=${formatCoord(used[0])}`,
    `destination=${formatCoord(used[used.length - 1])}`,
  ];
  if (waypoints.length > 0) params.push(`waypoints=${waypoints.join('%7C')}`);
  params.push(`travelmode=${travelMode}`);

  return {
    url: `https://www.google.com/maps/dir/?${params.join('&')}`,
    includedPoints: used.length,
    droppedPoints: chain.length - used.length,
    truncated: chain.length > used.length,
  };
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

export function heroSub(scored: ScoredPlace, unit: TempUnit): string {
  const { best } = scored;
  return `${dayLabel(best.date)} · ${formatSunHours(best.sunshineDuration)} sun · ${formatTemp(best.tempMax, unit)}`;
}

export function rowMeta(scored: ScoredPlace, unit: TempUnit, system: UnitSystem): string {
  const { best, distanceKm } = scored;
  return `${formatSunHours(best.sunshineDuration)} sun · ${formatTemp(best.tempMax, unit)} · ${formatDistance(distanceKm, system)}`;
}

export function datedRowMeta(scored: ScoredPlace, unit: TempUnit, system: UnitSystem): string {
  return `${dayLabel(scored.best.date)} · ${rowMeta(scored, unit, system)}`;
}
