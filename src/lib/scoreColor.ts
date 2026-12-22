export interface ScoreBand {
  min: number;
  index: 0 | 1 | 2 | 3 | 4;
  word: string;
  color: string;
  text: string;
}

const ON_FILL_DARK = '#231b10';
const ON_FILL_LIGHT = '#fffdf8';

export const SCORE_BANDS: ScoreBand[] = [
  { min: 0, index: 0, word: 'Gloomy', color: '#5f6b7a', text: ON_FILL_LIGHT },
  { min: 25, index: 1, word: 'Dull', color: '#9a8d79', text: ON_FILL_DARK },
  { min: 45, index: 2, word: 'Fair', color: '#d4a94a', text: ON_FILL_DARK },
  { min: 65, index: 3, word: 'Bright', color: '#f0a21e', text: ON_FILL_DARK },
  { min: 85, index: 4, word: 'Glorious', color: '#ffbe2e', text: ON_FILL_DARK },
];

export function scoreBand(score: number): ScoreBand {
  let band = SCORE_BANDS[0];
  for (const candidate of SCORE_BANDS) {
    if (score >= candidate.min) band = candidate;
  }
  return band;
}

export function scoreVar(score: number): string {
  return `var(--color-score-${scoreBand(score).index})`;
}

export function isDimScore(score: number): boolean {
  return scoreBand(score).index < 2;
}

export function scoreColor(score: number): string {
  return scoreBand(score).color;
}

export function scoreTextColor(score: number): string {
  return scoreBand(score).text;
}

export const SCORE_STOPS = SCORE_BANDS;

export function scoreStepExpression(property: string): unknown[] {
  const expr: unknown[] = ['step', ['get', property], SCORE_BANDS[0].color];
  for (const band of SCORE_BANDS.slice(1)) expr.push(band.min, band.color);
  return expr;
}

export function scoreTextStepExpression(property: string): unknown[] {
  const expr: unknown[] = ['step', ['get', property], SCORE_BANDS[0].text];
  for (const band of SCORE_BANDS.slice(1)) expr.push(band.min, band.text);
  return expr;
}
