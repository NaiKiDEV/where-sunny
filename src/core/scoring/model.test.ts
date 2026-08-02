import { describe, expect, it } from 'vitest';
import type { ScorePartId } from './explain';
import {
  CURRENT_SCORE_MODEL,
  SCORE_FACTORS,
  SCORE_MODEL_REVISIONS,
  SCORE_MODEL_VERSION,
  SCORE_NORM,
} from './model';
import { SCORE_WEIGHTS } from './score';

describe('SCORE_FACTORS', () => {
  it('describes every scored factor exactly once', () => {
    const ids = SCORE_FACTORS.map((f) => f.id).sort();
    const expected: ScorePartId[] = ['cloud', 'rain', 'rainAmount', 'sun', 'warmth', 'wind'];
    expect(ids).toEqual(expected);
  });

  it('marks sunshine and warmth as boosts and the rest as penalties', () => {
    const byId = Object.fromEntries(SCORE_FACTORS.map((f) => [f.id, f.direction]));
    expect(byId.sun).toBe('boost');
    expect(byId.warmth).toBe('boost');
    expect(byId.cloud).toBe('penalty');
    expect(byId.rain).toBe('penalty');
    expect(byId.rainAmount).toBe('penalty');
    expect(byId.wind).toBe('penalty');
  });

  it('is ordered strongest lever first', () => {
    const influences = SCORE_FACTORS.map((f) => f.influence);
    const descending = [...influences].sort((a, b) => b - a);
    expect(influences).toEqual(descending);
  });

  // The whole point of the explainer is honesty: each factor's influence must be
  // the actual weight the scorer uses, or the "how it works" screen would lie.
  it('derives every influence from SCORE_WEIGHTS, not a hardcoded copy', () => {
    const weightOf: Record<ScorePartId, number> = {
      sun: SCORE_WEIGHTS.sun,
      warmth: SCORE_WEIGHTS.temp,
      cloud: SCORE_WEIGHTS.cloud,
      rain: SCORE_WEIGHTS.rain,
      rainAmount: SCORE_WEIGHTS.rainAmount,
      wind: SCORE_WEIGHTS.wind,
    };
    for (const factor of SCORE_FACTORS) {
      expect(factor.influence).toBe(Math.round((weightOf[factor.id] / SCORE_NORM) * 100));
    }
  });

  it('lets the two boosts reach a perfect 100 on a flawless day', () => {
    const boostShare = SCORE_FACTORS.filter((f) => f.direction === 'boost').reduce(
      (sum, f) => sum + weightById(f.id) / SCORE_NORM,
      0,
    );
    expect(boostShare * 100).toBeCloseTo(100);
  });
});

describe('score model versioning', () => {
  it('exposes the current version as the newest revision, never a loose copy', () => {
    const newest = SCORE_MODEL_REVISIONS[SCORE_MODEL_REVISIONS.length - 1];
    expect(CURRENT_SCORE_MODEL).toBe(newest);
    expect(SCORE_MODEL_VERSION).toBe(newest.version);
  });

  it('lists revisions oldest first with ascending versions and real dates', () => {
    const versions = SCORE_MODEL_REVISIONS.map((r) => r.version);
    expect(versions).toEqual([...versions].sort((a, b) => a - b));
    expect(new Set(versions).size).toBe(versions.length);
    for (const revision of SCORE_MODEL_REVISIONS) {
      expect(revision.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(revision.summary.length).toBeGreaterThan(0);
    }
  });

  // A weight added without an entry here would move every ranking silently,
  // which is exactly what the version log exists to prevent.
  it('is at v2 or later now that rain amount is scored', () => {
    expect(SCORE_WEIGHTS.rainAmount).toBeGreaterThan(0);
    expect(SCORE_MODEL_VERSION).toBeGreaterThanOrEqual(2);
  });
});

function weightById(id: ScorePartId): number {
  switch (id) {
    case 'sun':
      return SCORE_WEIGHTS.sun;
    case 'warmth':
      return SCORE_WEIGHTS.temp;
    case 'cloud':
      return SCORE_WEIGHTS.cloud;
    case 'rain':
      return SCORE_WEIGHTS.rain;
    case 'rainAmount':
      return SCORE_WEIGHTS.rainAmount;
    case 'wind':
      return SCORE_WEIGHTS.wind;
  }
}
