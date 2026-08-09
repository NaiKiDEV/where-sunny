import { describe, expect, it } from 'vitest';
import {
  SCORE_BANDS,
  scoreBand,
  scoreStepExpression,
  scoreTextColor,
  scoreVar,
} from './scoreColor';
import { scoreWord } from './scoreLabel';

describe('scoreBand', () => {
  it('maps each band to the range the design ramp declares', () => {
    const cases: [number, string][] = [
      [0, 'Gloomy'],
      [24, 'Gloomy'],
      [25, 'Dull'],
      [44, 'Dull'],
      [45, 'Fair'],
      [64, 'Fair'],
      [65, 'Bright'],
      [84, 'Bright'],
      [85, 'Glorious'],
      [100, 'Glorious'],
    ];
    for (const [score, word] of cases) {
      expect(scoreBand(score).word, `score ${score}`).toBe(word);
    }
  });

  it('holds the floor band below zero rather than returning undefined', () => {
    expect(scoreBand(-10).word).toBe('Gloomy');
  });

  it('gives the word and the colour the same boundaries', () => {
    for (let score = 0; score <= 100; score += 1) {
      expect(scoreWord(score)).toBe(scoreBand(score).word);
    }
  });
});

describe('score colours', () => {
  it('pairs every fill with text that clears 4.5:1', () => {
    const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    };
    for (const band of SCORE_BANDS) {
      const [hi, lo] = [luminance(band.color), luminance(band.text)].sort((a, b) => b - a);
      expect((hi + 0.05) / (lo + 0.05), band.word).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('exposes the themed custom property for DOM call sites', () => {
    expect(scoreVar(72)).toBe('var(--color-score-3)');
    expect(scoreVar(10)).toBe('var(--color-score-0)');
  });

  it('keeps text and fill on the same band', () => {
    expect(scoreTextColor(10)).toBe(SCORE_BANDS[0].text);
    expect(scoreTextColor(90)).toBe(SCORE_BANDS[4].text);
  });
});

describe('scoreStepExpression', () => {
  it('emits a MapLibre step with a stop per band boundary', () => {
    expect(scoreStepExpression('score')).toEqual([
      'step',
      ['get', 'score'],
      '#5f6b7a',
      25,
      '#9a8d79',
      45,
      '#d4a94a',
      65,
      '#f0a21e',
      85,
      '#ffbe2e',
    ]);
  });
});
