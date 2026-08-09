import { scoreBand } from './scoreColor';

export function scoreWord(score: number): string {
  return scoreBand(score).word;
}
