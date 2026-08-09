/**
 * The sun score ramp - the one thing this app knows that others do not, so it
 * is a shape and a colour before it is a number.
 *
 * Bands and colours come from `00 Foundations > Score Ramp` in wheresunny.pen
 * and are mirrored by --color-score-0..4 in styles/tokens.css. They are
 * **identical in light and dark on purpose**: these colours carry meaning, not
 * style, so a 72 must not look like a different score after dark.
 *
 * The hex values are duplicated here rather than read from the custom
 * properties because MapLibre paint expressions take literals, not var()
 * references - a layer cannot resolve a CSS variable. DOM code should prefer
 * `scoreVar()` so the stylesheet stays the single visual source; this module is
 * the fallback for the map and for inline style props.
 */
export interface ScoreBand {
  /** Lowest score in the band. */
  min: number;
  /** Position in the ramp, matching --color-score-{index}. */
  index: 0 | 1 | 2 | 3 | 4;
  /** Plain-language name, so a score is never an unexplained number. */
  word: string;
  color: string;
  /** Ink for text sitting ON the fill. Every pairing here clears 4.5:1. */
  text: string;
}

/** Dark ink carries every band except the slate low end, which needs light. */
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

/**
 * The themed custom property for a score, e.g. `var(--color-score-3)`. Preferred
 * over `scoreColor` anywhere the value lands in the DOM, so the ramp can be
 * retuned in one stylesheet instead of a rebuild.
 */
export function scoreVar(score: number): string {
  return `var(--color-score-${scoreBand(score).index})`;
}

export function scoreColor(score: number): string {
  return scoreBand(score).color;
}

export function scoreTextColor(score: number): string {
  return scoreBand(score).text;
}

/** Kept as an alias of the ramp so the legend cannot drift from the bands. */
export const SCORE_STOPS = SCORE_BANDS;

/** MapLibre step expression mirroring the same bands. */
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
