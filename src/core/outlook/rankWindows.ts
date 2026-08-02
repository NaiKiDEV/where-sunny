import { type ComfortPrefs, DEFAULT_COMFORT, scoreDays } from '../scoring/score';
import type { DayForecast } from '../types';
import { type BestWindowEntry, DEFAULT_WINDOW_LENGTHS } from './bestWindow';
import {
  type BestWindowResult,
  type ScoreableDay,
  searchWindows,
  toDayNumber,
} from './windowSearch';

/**
 * "Where should I go, and which days?" across several places at once.
 *
 * bestWindow answers that for one place over its whole forecast. This ranks
 * the same answer across a shortlist, constrained to the dates the user
 * actually has free, so a leave window like 10-24 Aug resolves to one ordered
 * list instead of six detail panels.
 *
 * Pure and score-model agnostic: it consumes days that are already scored, so
 * a change to how a day is scored flows through without touching this file.
 */

/** Inclusive user-chosen date range, YYYY-MM-DD on both ends. */
export interface DateRange {
  startDate: string;
  endDate: string;
}

/** A place plus its already-scored days; `score: null` = unscoreable, as in bestWindow. */
export interface RankablePlace<TPlace> {
  /** Stable identity, and the final tiebreak - so equal entries never shuffle between renders. */
  key: string;
  place: TPlace;
  days: BestWindowEntry[];
}

/** Same, carrying raw forecast days for the scoreDays convenience path. */
export interface RankableForecastPlace<TPlace> {
  key: string;
  place: TPlace;
  days: DayForecast[];
}

/** How much of the requested range the data actually reaches. */
export interface RangeCoverage {
  /** Inclusive day count of the requested range; 0 when the range is unusable. */
  requestedDays: number;
  /** Distinct days inside the range carrying a usable score. */
  coveredDays: number;
  /** Bounds of the covered days; null when nothing inside the range is covered. */
  firstCoveredDate: string | null;
  lastCoveredDate: string | null;
}

/**
 * Why the range is or is not answerable. `before-forecast` and
 * `beyond-forecast` are derived from the data itself, not a clock: a range
 * ending before every known day has passed, one starting after the last known
 * day is past the horizon and simply not forecast yet.
 */
export type RangeCoverageStatus =
  | 'covered'
  | 'partial'
  | 'before-forecast'
  | 'beyond-forecast'
  | 'uncovered';

/**
 * `no-data` = nothing scoreable in the range (check back later),
 * `no-window` = some days but no consecutive run long enough,
 * `below-floor` = windows exist but none is worth recommending.
 */
export type UnrankedReason = 'no-data' | 'no-window' | 'below-floor';

export interface RankedWindow<TPlace> {
  key: string;
  place: TPlace;
  /** The recommendation, in the exact shape the single-place chip already renders. */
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
  /** The range as used - ends swapped into order. Echoed so the UI labels what it answered. */
  range: DateRange;
  /** Best first. Empty when nothing clears the floor - never a consolation pick. */
  entries: RankedWindow<TPlace>[];
  /** Every other input place, in input order, with why it is missing. */
  unranked: UnrankedPlace<TPlace>[];
  /** Union across places: how far any forecast reaches into the range. */
  coverage: RangeCoverage;
  status: RangeCoverageStatus;
}

// bestWindow additionally suppresses below 5 scoreable days. That floor guards
// against judging a whole forecast on thin data and does not transfer here:
// when the user asks about three specific days, three scoreable days is full
// coverage, not thin data. Coverage is reported explicitly instead.

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isIsoDate(value: string): boolean {
  return ISO_DATE_PATTERN.test(value) && Number.isFinite(toDayNumber(value));
}

function isScoreable(entry: BestWindowEntry): boolean {
  return entry.score !== null && Number.isFinite(entry.score) && isIsoDate(entry.date);
}

/** Ends swapped into order; null when either end is not a usable ISO date. */
function normalizeRange(range: DateRange): DateRange | null {
  if (!isIsoDate(range.startDate) || !isIsoDate(range.endDate)) return null;
  return range.startDate <= range.endDate
    ? { startDate: range.startDate, endDate: range.endDate }
    : { startDate: range.endDate, endDate: range.startDate };
}

/**
 * Scoreable days inside the range, chronological. Duplicate dates collapse to
 * the first: counting one calendar day twice would inflate a window average.
 */
function scoreableInRange(entries: BestWindowEntry[], range: DateRange): ScoreableDay[] {
  const sorted = entries
    .filter(
      (entry) => isScoreable(entry) && entry.date >= range.startDate && entry.date <= range.endDate,
    )
    .map((entry) => ({ date: entry.date, score: entry.score!, dayNumber: toDayNumber(entry.date) }))
    .sort((a, b) => a.dayNumber - b.dayNumber);
  return sorted.filter((day, index) => index === 0 || day.date !== sorted[index - 1].date);
}

/** Earliest and latest scoreable date across every place, ignoring the range. */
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

/**
 * Ranking key, best first: highest average, then the longer trip, then the
 * earlier start, then place key.
 *
 * The average leads because it is the number the UI shows - a list sorted by
 * anything else reads as broken next to its own labels. Length only breaks
 * exact ties. The longer-vs-sunnier trade lives one level down, inside each
 * place's own window search (bestWindow's CLOSE_AVG_MARGIN rule), so a place
 * with a genuinely good long stretch already presents it as such before any
 * cross-place comparison happens.
 *
 * Every step compares concrete values, so the order is total and transitive -
 * no banded comparison, no dependence on which other places are in the list.
 */
export function compareRankedWindows(a: RankedWindow<unknown>, b: RankedWindow<unknown>): number {
  if (a.window.avgScore !== b.window.avgScore) return b.window.avgScore - a.window.avgScore;
  if (a.window.length !== b.window.length) return b.window.length - a.window.length;
  if (a.window.startDate !== b.window.startDate) return a.window.startDate < b.window.startDate ? -1 : 1;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

/**
 * The best window for each place inside the user's range, ranked best first.
 *
 * Windows are built only from scoreable days that fall inside the range, and
 * never bridge a missing or null-scored day - so a returned window is always
 * genuinely bookable. A place appears in `entries` only when its window clears
 * the shared average floor searchWindows applies; everything else lands in
 * `unranked` with a reason rather than being quietly dropped.
 *
 * Coverage is reported, never assumed: a range reaching past the forecast
 * horizon, starting in the past, or only partly covered for one place still
 * ranks whatever is genuinely covered and says so through `coverage` and
 * `status`. Places with fewer covered days are neither boosted nor penalised -
 * the ranking key is a mean, so it is length-neutral, and every place searches
 * the same lengths over the same range. Thin coverage does make a high average
 * easier to hit by chance, which is why `coverage` sits on every entry: that
 * is a fact for the UI to show, not a number to secretly discount.
 */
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

/**
 * Ranking over raw forecast days, scored with the exact same model as the day
 * strip and the single-place best-window chip (scoreDays + the user's comfort
 * profile). Convenience for callers holding PlaceForecast days.
 */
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
