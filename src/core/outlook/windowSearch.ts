/**
 * The sliding-window search shared by bestWindow (whole forecast) and
 * rankWindows (a user-chosen date range).
 *
 * Both answer the same question - "which consecutive days here are worth
 * travelling for?" - and must answer it identically, or a place's chip and its
 * row in a ranked list disagree on screen. Only the days fed in and the floors
 * applied around the search differ, so the rule itself lives here once.
 */

export interface BestWindowResult {
  startDate: string;
  endDate: string;
  /** Unrounded mean score across the window - round at the display layer. */
  avgScore: number;
  /** Window length in days. */
  length: number;
}

/** A day carrying a usable score, placed on the calendar. */
export interface ScoreableDay {
  date: string;
  score: number;
  /** Days since the Unix epoch - consecutive dates differ by exactly 1. */
  dayNumber: number;
}

export interface WindowSearchResult {
  best: BestWindowResult | null;
  /** True when at least one window could be built, whatever its average. */
  hasCandidate: boolean;
}

/**
 * Never recommend a bad trip: suppress below this average.
 *
 * Exported because the trip solver applies the same floor to a stop's stay
 * (docs/plans/trip-solver.md). A place the finder refuses to recommend as a
 * window must not appear as a solver stop on the same days, or the two
 * surfaces contradict each other on screen.
 */
export const MIN_AVG_SCORE = 55;

// Two windows count as "equally sunny" when their average scores sit within
// this many points. A longer window landing inside this margin of the best
// average is preferred, so a genuinely-good longer stretch surfaces instead of
// a marginally-sunnier short one.
const CLOSE_AVG_MARGIN = 3;

const MS_PER_DAY = 86_400_000;

export function toDayNumber(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

/** Splits chronologically sorted days into runs of consecutive calendar days. */
export function consecutiveRuns(days: ScoreableDay[]): ScoreableDay[][] {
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
 * The best window over already-collected scoreable days. A missing calendar day
 * or a null-scored day breaks the window - gaps are never bridged, so a
 * returned window is always genuinely bookable.
 *
 * Selection among windows clearing the MIN_AVG_SCORE floor: take the highest
 * average A*, then among windows whose average is within CLOSE_AVG_MARGIN of A*
 * prefer the longest (ties: higher average, then earliest start). So a
 * near-best longer stretch wins over a marginally-sunnier short one, while a
 * clearly-worse long window never displaces a much sunnier short one. The rule
 * is deterministic.
 *
 * `hasCandidate` separates "no run long enough to fit any window" from "windows
 * existed but none was worth recommending" - callers surface different copy for
 * the two, and only the search knows which happened.
 */
export function searchWindows(days: ScoreableDay[], lengths: number[]): WindowSearchResult {
  const usableLengths = lengths.filter((length) => Number.isInteger(length) && length >= 1);
  let hasCandidate = false;
  const eligible: BestWindowResult[] = [];
  for (const run of consecutiveRuns(days)) {
    for (const length of usableLengths) {
      for (let start = 0; start + length <= run.length; start += 1) {
        hasCandidate = true;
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
  if (eligible.length === 0) return { best: null, hasCandidate };

  const bestAvg = Math.max(...eligible.map((window) => window.avgScore));
  const contenders = eligible.filter((window) => window.avgScore >= bestAvg - CLOSE_AVG_MARGIN);
  contenders.sort(preferLongerThenSunnierThenEarlier);
  return { best: contenders[0], hasCandidate };
}
