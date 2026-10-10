const MIN_ETA_SPEED_MPS = 1;
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const SECONDS_PER_MINUTE = 60;
const METERS_PER_KM = 1000;

export function clockToMinutes(hhmm: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!match) return null;
  return Number(match[1]) * MINUTES_PER_HOUR + Number(match[2]);
}

export function minutesSinceMidnight(now: Date): number {
  return now.getHours() * MINUTES_PER_HOUR + now.getMinutes();
}

export function addMinutesToClock(now: Date, minutes: number): string {
  const arrival = new Date(now);
  arrival.setMinutes(arrival.getMinutes() + minutes);
  return `${String(arrival.getHours()).padStart(2, '0')}:${String(arrival.getMinutes()).padStart(2, '0')}`;
}

export function estimateEtaMinutes(distanceKm: number | null, speedMps: number | null): number | null {
  if (distanceKm === null || !speedMps || speedMps <= MIN_ETA_SPEED_MPS) return null;
  return Math.round((distanceKm * METERS_PER_KM) / speedMps / SECONDS_PER_MINUTE);
}

interface AfterSunsetInput {
  arrivalIsDay: boolean | null;
  etaMinutes: number | null;
  sunsetClock: string | null;
  now: Date;
}

export function arrivesAfterSunset({
  arrivalIsDay,
  etaMinutes: eta,
  sunsetClock,
  now,
}: AfterSunsetInput): boolean {
  if (arrivalIsDay !== null) return !arrivalIsDay;
  if (eta === null || sunsetClock === null) return false;
  const sunsetMinutes = clockToMinutes(sunsetClock);
  if (sunsetMinutes === null) return false;
  const arrivalMinutes = minutesSinceMidnight(now) + eta;
  return arrivalMinutes < MINUTES_PER_DAY && arrivalMinutes > sunsetMinutes;
}
