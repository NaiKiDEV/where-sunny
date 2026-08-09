import { type ComfortPrefs, DEFAULT_COMFORT, scoreDays } from '../scoring/score';
import type { DayForecast } from '../types';
import { type BestWindowEntry, DEFAULT_WINDOW_LENGTHS } from './bestWindow';
import {
  type BestWindowResult,
  type ScoreableDay,
  searchWindows,
  toDayNumber,
} from './windowSearch';




export interface DateRange {
  startDate: string;
  endDate: string;
}


export interface RankablePlace<TPlace> {
  
  key: string;
  place: TPlace;
  days: BestWindowEntry[];
}


export interface RankableForecastPlace<TPlace> {
  key: string;
  place: TPlace;
  days: DayForecast[];
}


export interface RangeCoverage {
  
  requestedDays: number;
  
  coveredDays: number;
  
  firstCoveredDate: string | null;
  lastCoveredDate: string | null;
}


export type RangeCoverageStatus =
  | 'covered'
  | 'partial'
  | 'before-forecast'
  | 'beyond-forecast'
  | 'uncovered';


export type UnrankedReason = 'no-data' | 'no-window' | 'below-floor';

export interface RankedWindow<TPlace> {
  key: string;
  place: TPlace;
  
  window: BestWindowResult;
  coverage: RangeCoverage;
}

export interface UnrankedPlace<TPlace> {
  key: string;
  place: TPlace;
  reason: UnrankedReason;
  coverage: RangeCoverage;
}

export interface WindowRanking<TPlace> {
  
  range: DateRange;
  
  entries: RankedWindow<TPlace>[];
  
  unranked: UnrankedPlace<TPlace>[];
  
  coverage: RangeCoverage;
  status: RangeCoverageStatus;
}






const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isIsoDate(value: string): boolean {
  return ISO_DATE_PATTERN.test(value) && Number.isFinite(toDayNumber(value));
}

function isScoreable(entry: BestWindowEntry): boolean {
  return entry.score !== null && Number.isFinite(entry.score) && isIsoDate(entry.date);
}


function normalizeRange(range: DateRange): DateRange | null {
  if (!isIsoDate(range.startDate) || !isIsoDate(range.endDate)) return null;
  return range.startDate <= range.endDate
    ? { startDate: range.startDate, endDate: range.endDate }
    : { startDate: range.endDate, endDate: range.startDate };
}


function scoreableInRange(entries: BestWindowEntry[], range: DateRange): ScoreableDay[] {
  const sorted = entries
    .filter(
      (entry) => isScoreable(entry) && entry.date >= range.startDate && entry.date <= range.endDate,
    )
    .map((entry) => ({ date: entry.date, score: entry.score!, dayNumber: toDayNumber(entry.date) }))
    .sort((a, b) => a.dayNumber - b.dayNumber);
  return sorted.filter((day, index) => index === 0 || day.date !== sorted[index - 1].date);
}


function forecastBounds<TPlace>(places: RankablePlace<TPlace>[]): {
  first: string | null;
  last: string | null;
} {
  let first: string | null = null;
  let last: string | null = null;
  for (const entry of places) {
    for (const day of entry.days) {
      if (!isScoreable(day)) continue;
      if (first === null || day.date < first) first = day.date;
      if (last === null || day.date > last) last = day.date;
    }
  }
  return { first, last };
}

function coverageOf(days: { date: string }[], requestedDays: number): RangeCoverage {
  return {
    requestedDays,
    coveredDays: days.length,
    firstCoveredDate: days.length > 0 ? days[0].date : null,
    lastCoveredDate: days.length > 0 ? days[days.length - 1].date : null,
  };
}

function coverageStatus(
  coverage: RangeCoverage,
  range: DateRange,
  bounds: { first: string | null; last: string | null },
): RangeCoverageStatus {
  if (coverage.coveredDays > 0) {
    return coverage.coveredDays >= coverage.requestedDays ? 'covered' : 'partial';
  }
  if (bounds.last !== null && range.startDate > bounds.last) return 'beyond-forecast';
  if (bounds.first !== null && range.endDate < bounds.first) return 'before-forecast';
  return 'uncovered';
}


export function compareRankedWindows(a: RankedWindow<unknown>, b: RankedWindow<unknown>): number {
  if (a.window.avgScore !== b.window.avgScore) return b.window.avgScore - a.window.avgScore;
  if (a.window.length !== b.window.length) return b.window.length - a.window.length;
  if (a.window.startDate !== b.window.startDate) return a.window.startDate < b.window.startDate ? -1 : 1;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}


export function rankWindows<TPlace>(
  places: RankablePlace<TPlace>[],
  range: DateRange,
  lengths: number[] = DEFAULT_WINDOW_LENGTHS,
): WindowRanking<TPlace> {
  const normalized = normalizeRange(range);
  if (normalized === null) {
    return {
      range,
      entries: [],
      unranked: places.map((entry) => ({
        key: entry.key,
        place: entry.place,
        reason: 'no-data',
        coverage: coverageOf([], 0),
      })),
      coverage: coverageOf([], 0),
      status: 'uncovered',
    };
  }

  const requestedDays = toDayNumber(normalized.endDate) - toDayNumber(normalized.startDate) + 1;

  const entries: RankedWindow<TPlace>[] = [];
  const unranked: UnrankedPlace<TPlace>[] = [];
  const coveredDates = new Set<string>();

  for (const input of places) {
    const inRange = scoreableInRange(input.days, normalized);
    for (const day of inRange) coveredDates.add(day.date);

    const coverage = coverageOf(inRange, requestedDays);
    const identity = { key: input.key, place: input.place };
    if (inRange.length === 0) {
      unranked.push({ ...identity, reason: 'no-data', coverage });
      continue;
    }

    const search = searchWindows(inRange, lengths);
    if (search.best === null) {
      const reason: UnrankedReason = search.hasCandidate ? 'below-floor' : 'no-window';
      unranked.push({ ...identity, reason, coverage });
      continue;
    }
    entries.push({ ...identity, window: search.best, coverage });
  }

  entries.sort(compareRankedWindows);

  const unionDates = [...coveredDates].sort().map((date) => ({ date }));
  const coverage = coverageOf(unionDates, requestedDays);
  return {
    range: normalized,
    entries,
    unranked,
    coverage,
    status: coverageStatus(coverage, normalized, forecastBounds(places)),
  };
}


export function rankForecastWindows<TPlace>(
  places: RankableForecastPlace<TPlace>[],
  range: DateRange,
  prefs: ComfortPrefs = DEFAULT_COMFORT,
  lengths: number[] = DEFAULT_WINDOW_LENGTHS,
): WindowRanking<TPlace> {
  return rankWindows(
    places.map((entry) => ({
      key: entry.key,
      place: entry.place,
      days: scoreDays(entry.days, prefs).map((day) => ({ date: day.date, score: day.score })),
    })),
    range,
    lengths,
  );
}
