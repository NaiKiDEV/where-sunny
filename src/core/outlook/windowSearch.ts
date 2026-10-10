export interface BestWindowResult {
  startDate: string;
  endDate: string;
  avgScore: number;
  length: number;
}

export interface ScoreableDay {
  date: string;
  score: number;
  dayNumber: number;
}

export interface WindowSearchResult {
  best: BestWindowResult | null;
  hasCandidate: boolean;
}

export const MIN_AVG_SCORE = 55;

const CLOSE_AVG_MARGIN = 3;

const MS_PER_DAY = 86_400_000;

export function toDayNumber(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

export function toScoreableDays(
  entries: readonly { date: string; score: number | null }[],
): ScoreableDay[] {
  return entries
    .filter((entry): entry is { date: string; score: number } => entry.score !== null && Number.isFinite(entry.score))
    .map((entry) => ({ date: entry.date, score: entry.score, dayNumber: toDayNumber(entry.date) }))
    .sort((a, b) => a.dayNumber - b.dayNumber);
}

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

function preferLongerThenSunnierThenEarlier(a: BestWindowResult, b: BestWindowResult): number {
  if (a.length !== b.length) return b.length - a.length;
  if (a.avgScore !== b.avgScore) return b.avgScore - a.avgScore;
  return a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0;
}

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
