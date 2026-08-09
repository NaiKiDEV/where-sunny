import { codeOf } from '../core/bannedCountries';
import { rangeLengthDays, type DateRange } from '../core/dates/range';
import { toLocalIsoDate } from '../core/scoring/window';
import type { LatLon } from '../core/types';

const SECONDS_PER_HOUR = 3600;
const MINUTES_PER_HOUR = 60;

/** Which system distances, speeds, and heights are shown in. Stored metric; converted on display. */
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

/** Drive-time duration: "45 min" under an hour, then "2 h" / "3 h 05 min". */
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

/** Which unit temperatures are shown in. Stored raw in Celsius; converted on display. */
export type TempUnit = 'c' | 'f';

export function toDisplayTemp(celsius: number, unit: TempUnit): number {
  return unit === 'f' ? (celsius * 9) / 5 + 32 : celsius;
}

/** Rounded degrees with the degree symbol but no unit letter ("20°"). For ranges that share a unit. */
export function formatTempBare(celsius: number, unit: TempUnit): string {
  return `${Math.round(toDisplayTemp(celsius, unit))}°`;
}

/** Rounded temperature with its unit symbol ("20°C" / "68°F"). */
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

/** Sea heights (waves, tidal range): one decimal up to 10, whole numbers above. */
export function formatSeaHeight(meters: number, system: UnitSystem): string {
  const isImperial = system === 'imperial';
  const value = isImperial ? meters * FEET_PER_METER : meters;
  const suffix = isImperial ? 'ft' : 'm';
  return value < 10 ? `${value.toFixed(1)} ${suffix}` : `${Math.round(value)} ${suffix}`;
}

/** Snow depths: whole centimetres or inches. */
export function formatSnowDepth(cm: number, system: UnitSystem): string {
  return system === 'imperial' ? `${Math.round(cm / CM_PER_INCH)} in` : `${Math.round(cm)} cm`;
}

/** Daily rain totals, one decimal under 10 mm so a trace never reads as "0 mm". */
export function formatRainAmount(mm: number, system: UnitSystem): string {
  if (system === 'imperial') return `${(mm / MM_PER_INCH).toFixed(2)} in`;
  return mm < 10 ? `${Number(mm.toFixed(1))} mm` : `${Math.round(mm)} mm`;
}

/** Hours of rain in a day, one decimal under 1 h so a brief shower never reads as "0 h". */
export function formatWetHours(hours: number): string {
  return hours < 1 ? `${Number(hours.toFixed(1))} h` : `${Math.round(hours)} h`;
}

/** "2026-07-12T05:12" -> "05:12"; "" when the input is too short to hold a time. */
export function formatClock(iso: string): string {
  return iso.length >= 16 ? iso.slice(11, 16) : '';
}

/** UV plain-language band (WHO scale). */
export function uvBand(uv: number): string {
  if (uv < 3) return 'Low';
  if (uv < 6) return 'Moderate';
  if (uv < 8) return 'High';
  if (uv < 11) return 'Very high';
  return 'Extreme';
}

/*
 * Lazy Intl.DateTimeFormat singletons, mirroring the Intl.DisplayNames usage
 * below. `toLocaleDateString(undefined, opts)` is ~20x slower per call because
 * V8 only caches the formatter when `locales` is omitted entirely - and these
 * run once per result card, up to 300 cards a render.
 */
let weekdayFormat: Intl.DateTimeFormat | null = null;
let weekdayDateFormat: Intl.DateTimeFormat | null = null;

function formatWeekday(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  weekdayFormat ??= new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  return weekdayFormat.format(new Date(y, m - 1, d));
}

/**
 * "Today" or a short weekday name ("Sat") - never "Tomorrow". For dated day
 * strips where the day after today needs no callout.
 */
export function shortDayLabel(isoDate: string, now = new Date()): string {
  if (isoDate === toLocalIsoDate(now)) return 'Today';
  return formatWeekday(isoDate);
}

/** Day-of-month from an ISO date ("2026-07-15" → 15). */
export function dayOfMonth(isoDate: string): number {
  return Number(isoDate.slice(8, 10));
}

/** "Today", "Tomorrow", or a short weekday name ("Sat"). */
export function dayLabel(isoDate: string, now = new Date()): string {
  if (isoDate === toLocalIsoDate(now)) return 'Today';
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (isoDate === toLocalIsoDate(tomorrow)) return 'Tomorrow';
  return formatWeekday(isoDate);
}

/**
 * A concrete calendar date with weekday ("Fri, 1 Aug"). Unlike dayLabel it never
 * collapses to "Today"/weekday-only, so dates weeks or months out stay distinct.
 */
export function formatWeekendDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  weekdayDateFormat ??= new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return weekdayDateFormat.format(new Date(y, m - 1, d));
}

// Same lazy-singleton discipline as the formatters above, and the same reason:
// `undefined` locales is the only form V8 caches the formatter for.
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
    // One month name for both ends: widen the end date's day part in place, so
    // the pattern around it - and its locale ordering - is left alone.
    const startDay = String(Number(range.start.slice(8, 10)));
    return joinParts(
      dayMonthParts(range.end, withYear).map((part) =>
        part.type === 'day' ? { ...part, value: `${startDay}-${part.value}` } : part,
      ),
    );
  }

  // The year rides the end alone unless the span actually crosses new year.
  const start = joinParts(dayMonthParts(range.start, withYear && startYear !== endYear));
  return `${start} - ${joinParts(dayMonthParts(range.end, withYear))}`;
}

/**
 * A travel span in as few characters as it can be said: "10-24 Aug" while both
 * ends share a month, "28 Aug - 3 Sep" across two, and the year only when it is
 * not the current one. Day/month order follows the device, so an en-US reader
 * gets "Aug 10-24" - the same locale deference every date helper here applies.
 */
export function formatDateRangeCompact(range: DateRange, now = new Date()): string {
  const startYear = Number(range.start.slice(0, 4));
  const endYear = Number(range.end.slice(0, 4));
  return dateRangeCompact(range, startYear !== now.getFullYear() || endYear !== now.getFullYear());
}

/**
 * The same span with the year never spelled out, for a fixed-width date chip
 * that has no room for it. Only safe where the span is self-evidently near -
 * the calendar chips only ever show dates that have not passed yet.
 */
export function formatDayMonthRange(range: DateRange): string {
  return dateRangeCompact(range, false);
}

/**
 * How long a span is, counted the way a trip is booked: an inclusive 15-day
 * span is 14 nights. A single day has no nights to count, so it reports the day
 * rather than "0 nights".
 */
export function formatNights(range: DateRange): string {
  const nights = rangeLengthDays(range) - 1;
  if (nights < 1) return '1 day';
  return nights === 1 ? '1 night' : `${nights} nights`;
}

/** Two-letter ISO country code → emoji flag. */
export function countryFlag(countryCode: string): string {
  if (!/^[A-Za-z]{2}$/.test(countryCode)) return '';
  return [...countryCode.toUpperCase()]
    .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
    .join('');
}

// Lazy singleton, mirroring core/currency's Intl.DisplayNames usage.
let regionNames: Intl.DisplayNames | null = null;

/**
 * English country display name for a place ("PT" → "Portugal"). Bundled cities
 * carry the alpha-2 code (in `country`), geocoded places a full name - resolve
 * codes via Intl and pass full names through. Undefined when unresolvable.
 */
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
      // Region data unavailable - fall through to the raw name check.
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

/** Human label for a WMO weather code. See weatherVisual() for the matching icon. */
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

/** Google caps the public Maps URL API at 9 intermediate waypoints. */
const MAX_WAYPOINTS = 9;

/** Origin + 9 waypoints + destination: the longest chain one URL can express. */
const MAX_CHAIN_POINTS = MAX_WAYPOINTS + 2;

/** ~0.1 m - finer than any stop needs, and short enough to never go exponential. */
const COORD_DECIMALS = 6;

export interface TripDirections {
  url: string;
  /** Chain points the URL routes through, in order. Counts the origin. */
  includedPoints: number;
  /** Points left off past the waypoint cap - tell the user rather than pretend. */
  droppedPoints: number;
  /** Derived from droppedPoints, for callers that only need the yes/no. */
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

/**
 * Multi-stop Google Maps directions for a whole planned trip: the last step
 * between "trip planned here" and "driving it", without retyping every stop.
 *
 * `chain` is the journey in visiting order - origin first, then each stop. Over
 * the waypoint cap the TAIL is dropped, never the middle: an 11-point prefix is
 * a real leg of the planned journey, whereas keeping the true final destination
 * would invent a leg that skips whatever sits between. `droppedPoints` says how
 * many were left off so the UI can say so out loud.
 *
 * Null for anything unroutable (under two points, or a coordinate that is not a
 * real position) - matching directionsUrl above and the rest of this file,
 * which never throws and returns nothing when it has nothing to say.
 */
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
  // Pipe percent-encoded as in Google's own documented example; the commas stay
  // raw, exactly as the single-destination link above already sends them.
  if (waypoints.length > 0) params.push(`waypoints=${waypoints.join('%7C')}`);
  params.push(`travelmode=${travelMode}`);

  return {
    url: `https://www.google.com/maps/dir/?${params.join('&')}`,
    includedPoints: used.length,
    droppedPoints: chain.length - used.length,
    truncated: chain.length > used.length,
  };
}
