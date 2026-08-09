import { scoreBand } from './scoreColor';

/**
 * Plain-language bands so a score is never just an unexplained number.
 *
 * Delegates to the ramp in scoreColor rather than carrying its own thresholds:
 * when the word and the colour disagreed, a score could read "Glorious" while
 * wearing the Bright fill. One table, one set of boundaries.
 */
export function scoreWord(score: number): string {
  return scoreBand(score).word;
}
