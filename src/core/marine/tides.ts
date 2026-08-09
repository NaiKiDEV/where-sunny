import type { SeaLevelHour } from './marine';

export interface TideEvent {
  time: string; // destination-local ISO minute time, passed through untouched
  height: number; // metres relative to mean sea level
}

export interface TideDay {
  highs: TideEvent[];
  lows: TideEvent[];
  range: number;
}

export const MIN_TIDAL_RANGE_M = 0.5;

export const NOTABLE_TIDAL_RANGE_M = 4;

interface SeaLevelPoint {
  time: string;
  height: number;
}

interface Run {
  start: number; // index into the compacted points, inclusive
  end: number;
  height: number;
}

function toRuns(points: SeaLevelPoint[]): Run[] {
  const runs: Run[] = [];
  points.forEach((point, i) => {
    const last = runs[runs.length - 1];
    if (last && last.height === point.height) {
      runs[runs.length - 1] = { ...last, end: i };
    } else {
      runs.push({ start: i, end: i, height: point.height });
    }
  });
  return runs;
}

function findExtrema(points: SeaLevelPoint[]): { highs: TideEvent[]; lows: TideEvent[] } {
  const runs = toRuns(points);
  const highs: TideEvent[] = [];
  const lows: TideEvent[] = [];
  if (runs.length < 2) return { highs, lows }; // flat or empty: nothing turns
  runs.forEach((run, i) => {
    const prev = runs[i - 1]?.height;
    const next = runs[i + 1]?.height;
    const isHigh =
      (prev === undefined || run.height > prev) && (next === undefined || run.height > next);
    const isLow =
      (prev === undefined || run.height < prev) && (next === undefined || run.height < next);
    if (!isHigh && !isLow) return;
    const mid = points[Math.floor((run.start + run.end) / 2)];
    (isHigh ? highs : lows).push({ time: mid.time, height: run.height });
  });
  return { highs, lows };
}

export function tidesForDay(hours: SeaLevelHour[], date: string): TideDay | null {
  const points = hours.filter((hour): hour is SeaLevelPoint => hour.height !== null);

  const dayHeights = points
    .filter((point) => point.time.startsWith(date))
    .map((point) => point.height);
  if (dayHeights.length === 0) return null;

  const range = Math.max(...dayHeights) - Math.min(...dayHeights);
  if (range < MIN_TIDAL_RANGE_M) return null;

  const { highs, lows } = findExtrema(points);
  const dayHighs = highs.filter((event) => event.time.startsWith(date));
  const dayLows = lows.filter((event) => event.time.startsWith(date));
  if (dayHighs.length === 0 || dayLows.length === 0) return null;

  return { highs: dayHighs, lows: dayLows, range };
}
