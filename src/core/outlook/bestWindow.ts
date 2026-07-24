import { type ComfortPrefs, DEFAULT_COMFORT, scoreDays } from '../scoring/score';
import type { DayForecast } from '../types';

/** One candidate day for the sliding window; `score: null` = unscoreable. */
export interface BestWindowEntry {
  /** Calendar date, YYYY-MM-DD. */
  date: string;
  score: number | null;
}

export interface BestWindowResult {
  startDate: string;
  endDate: string;
  /** Unrounded mean score across the window - round at the display layer. */
  avgScore: number;
  /** Window length in days. */
  length: number;
}

export const DEFAULT_WINDOW_LENGTHS = [2, 3, 4, 5];

// Never recommend a bad trip: suppress below this average, and when the
// forecast has too few scoreable days to make a recommendation meaningful.
const MIN_AVG_SCORE = 55;
const MIN_SCOREABLE_DAYS = 5;

// Two windows count as "equally sunny" when their average scores sit within
// this many points. A longer window landing inside this margin of the best
// average is preferred, so a genuinely-good longer stretch surfaces instead of
// a marginally-sunnier short one.
const CLOSE_AVG_MARGIN = 3;

const MS_PER_DAY = 86_400_000;

interface ScoreableDay {
  date: string;
  score: number;
  /** Days since the Unix epoch - consecutive dates differ by exactly 1. */
  dayNumber: number;
}

function toDayNumber(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

/** Splits chronologically sorted days into runs of consecutive calendar days. */
function consecutiveRuns(days: ScoreableDay[]): ScoreableDay[][] {
  const runs: ScoreableDay[][] = [];
  for (const day of days) {
    const run = runs[runs.length - 1];
    if (run && day.dayNumber === run[run.length - 1].dayNumber + 1) {
      run.push(day);
    } else {
      runs.push([day]);
    }
  }
  return runs;
}

/** Longer first, then sunnier, then earliest start - a total, transitive order. */
function preferLongerThenSunnierThenEarlier(a: BestWindowResult, b: BestWindowResult): number {
  if (a.length !== b.length) return b.length - a.length;
  if (a.avgScore !== b.avgScore) return b.avgScore - a.avgScore;
  return a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0;
}

/**
 * The best stretch of consecutive days to travel, found by sliding windows of
 * the given lengths over the scoreable days. A missing calendar day or a
 * null-scored day breaks the window - gaps are never bridged.
 *
 * Selection among windows clearing the MIN_AVG_SCORE floor: take the highest
 * average A*, then among windows whose average is within CLOSE_AVG_MARGIN of A*
 * prefer the longest (ties: higher average, then earliest start). So a
 * near-best longer stretch wins over a marginally-sunnier short one, while a
 * clearly-worse long window never displaces a much sunnier short one. The rule
 * is deterministic. Returns null when nothing is worth recommending: no window
 * clears 55, or fewer than 5 scoreable days overall.
 */
export function bestWindow(
  entries: BestWindowEntry[],
  lengths: number[] = DEFAULT_WINDOW_LENGTHS,
): BestWindowResult | null {
  const scoreable = entries
    .filter((entry) => entry.score !== null && Number.isFinite(entry.score))
    .map((entry) => ({ date: entry.date, score: entry.score!, dayNumber: toDayNumber(entry.date) }))
    .sort((a, b) => a.dayNumber - b.dayNumber);
  if (scoreable.length < MIN_SCOREABLE_DAYS) return null;

  const usableLengths = lengths.filter((length) => Number.isInteger(length) && length >= 1);
  if (usableLengths.length === 0) return null;

  const eligible: BestWindowResult[] = [];
  for (const run of consecutiveRuns(scoreable)) {
    for (const length of usableLengths) {
      for (let start = 0; start + length <= run.length; start += 1) {
        const windowDays = run.slice(start, start + length);
        const avgScore = windowDays.reduce((sum, day) => sum + day.score, 0) / length;
        if (avgScore < MIN_AVG_SCORE) continue;
        eligible.push({
          startDate: windowDays[0].date,
          endDate: windowDays[length - 1].date,
          avgScore,
          length,
        });
      }
    }
  }
  if (eligible.length === 0) return null;

  const bestAvg = Math.max(...eligible.map((window) => window.avgScore));
  const contenders = eligible.filter((window) => window.avgScore >= bestAvg - CLOSE_AVG_MARGIN);
  contenders.sort(preferLongerThenSunnierThenEarlier);
  return contenders[0];
}

/**
 * Best window over raw forecast days, scored with the exact same model as the
 * day strip and outlook strip (scoreDays + the user's comfort profile).
 * Convenience for callers holding a PlaceForecast: the best-window chip, and
 * stay links defaulting check-in/check-out to the window's dates.
 */
export function bestForecastWindow(
  days: DayForecast[],
  prefs: ComfortPrefs = DEFAULT_COMFORT,
  lengths: number[] = DEFAULT_WINDOW_LENGTHS,
): BestWindowResult | null {
  const scored = scoreDays(days, prefs);
  return bestWindow(
    scored.map((day) => ({ date: day.date, score: day.score })),
    lengths,
  );
}
