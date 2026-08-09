import { monthScore, type MonthlyNormal } from './normals';

const MONTHS_PER_YEAR = 12;
const SCHOOL_MONTHS_NORTH = [7, 8];
const SCHOOL_MONTHS_SOUTH = [12, 1];
const MIN_SCORE_SPREAD = 0.15;
const SHOULDER_RATIO = 0.9;
const OFF_PEAK_RATIO = 0.75;
const TOP_BAND_RATIO = 0.95;
const MAX_SHOULDER_MONTHS = 2;

export interface SeasonNote {
  kind: 'school-peak' | 'pleasant-peak';
  peakMonths: number[];
  shoulderMonths: number[];
  schoolMonths: number[];
}

export function seasonNote(months: MonthlyNormal[], latitude: number): SeasonNote | null {
  if (!Number.isFinite(latitude)) return null;
  const scores = scoreByMonth(months);
  if (!scores) return null;

  const values = [...scores.values()];
  const topScore = Math.max(...values);
  if (topScore - Math.min(...values) < MIN_SCORE_SPREAD) return null;

  const schoolMonths = latitude >= 0 ? SCHOOL_MONTHS_NORTH : SCHOOL_MONTHS_SOUTH;
  const scoreOf = (month: number): number => scores.get(month) ?? 0;
  const schoolPeak = schoolMonths.filter((month) => scoreOf(month) >= SHOULDER_RATIO * topScore);

  if (schoolPeak.length > 0) {
    const peakScore = Math.max(...schoolPeak.map(scoreOf));
    const shoulders = nearestShoulders(scores, schoolMonths, peakScore);
    if (shoulders.length === 0) return null;
    return {
      kind: 'school-peak',
      peakMonths: sortCalendar(schoolPeak),
      shoulderMonths: shoulders,
      schoolMonths: sortCalendar(schoolMonths),
    };
  }

  if (Math.max(...schoolMonths.map(scoreOf)) >= OFF_PEAK_RATIO * topScore) return null;

  const peakMonths = sortCalendar(
    [...scores.keys()].filter((month) => scoreOf(month) >= TOP_BAND_RATIO * topScore),
  );
  return {
    kind: 'pleasant-peak',
    peakMonths,
    shoulderMonths: nearestShoulders(scores, peakMonths, topScore),
    schoolMonths: sortCalendar(schoolMonths),
  };
}

function scoreByMonth(months: MonthlyNormal[]): Map<number, number> | null {
  if (months.length !== MONTHS_PER_YEAR) return null;
  const scores = new Map<number, number>();
  for (const normal of months) {
    if (normal.month < 1 || normal.month > MONTHS_PER_YEAR) return null;
    scores.set(normal.month, monthScore(normal));
  }
  return scores.size === MONTHS_PER_YEAR ? scores : null;
}

function nearestShoulders(
  scores: Map<number, number>,
  window: number[],
  peakScore: number,
): number[] {
  const candidates = [...scores.entries()]
    .filter(([month, score]) => !window.includes(month) && score >= SHOULDER_RATIO * peakScore)
    .map(([month]) => month)
    .sort((a, b) => distanceToWindow(a, window) - distanceToWindow(b, window) || a - b);
  return sortCalendar(candidates.slice(0, MAX_SHOULDER_MONTHS));
}

function distanceToWindow(month: number, window: number[]): number {
  return Math.min(...window.map((w) => circularMonthDistance(month, w)));
}

function circularMonthDistance(a: number, b: number): number {
  const diff = Math.abs(a - b);
  return Math.min(diff, MONTHS_PER_YEAR - diff);
}

function sortCalendar(months: number[]): number[] {
  return [...months].sort((a, b) => a - b);
}
