import { describe, expect, it } from 'vitest';
import { scoreDays } from '../scoring/score';
import type { DayForecast } from '../types';
import { type BestWindowEntry, bestWindow } from './bestWindow';
import {
  type DateRange,
  type RankablePlace,
  rankForecastWindows,
  rankWindows,
} from './rankWindows';

/** Entries on consecutive August 2026 days; a null score marks the day unscoreable. */
function augEntries(startDay: number, scores: (number | null)[]): BestWindowEntry[] {
  return scores.map((score, i) => ({
    date: `2026-08-${String(startDay + i).padStart(2, '0')}`,
    score,
  }));
}

function flat(startDay: number, dayCount: number, score: number): BestWindowEntry[] {
  return augEntries(startDay, Array.from({ length: dayCount }, () => score));
}

interface TestPlace {
  name: string;
}

function candidate(name: string, days: BestWindowEntry[]): RankablePlace<TestPlace> {
  return { key: name, place: { name }, days };
}

function forecastDay(date: string, sunshineRatio: number, tempMax = 22): DayForecast {
  return {
    date,
    sunshineDuration: sunshineRatio * 50_000,
    daylightDuration: 50_000,
    cloudCoverMean: (1 - sunshineRatio) * 100,
    precipProbMax: 10,
    tempMax,
    tempMin: tempMax - 8,
    weatherCode: 1,
  };
}

/** The motivating case: leave booked 10-24 August. */
const LEAVE: DateRange = { startDate: '2026-08-10', endDate: '2026-08-24' };

function rankedKeys(ranking: { entries: { key: string }[] }): string[] {
  return ranking.entries.map((entry) => entry.key);
}

describe('rankWindows ordering', () => {
  it('orders places by the average it will display', () => {
    const ranking = rankWindows(
      [
        candidate('nice', flat(10, 7, 80)),
        candidate('oslo', flat(10, 7, 60)),
        candidate('faro', flat(10, 7, 88)),
      ],
      LEAVE,
    );
    expect(rankedKeys(ranking)).toEqual(['faro', 'nice', 'oslo']);
    expect(ranking.entries[0].window).toEqual({
      startDate: '2026-08-10',
      endDate: '2026-08-14',
      avgScore: 88,
      length: 5,
    });
  });

  it('prefers the longer trip on an equal average', () => {
    const ranking = rankWindows(
      [candidate('short', flat(10, 3, 80)), candidate('long', flat(10, 5, 80))],
      LEAVE,
    );
    expect(rankedKeys(ranking)).toEqual(['long', 'short']);
    expect(ranking.entries[0].window.length).toBe(5);
    expect(ranking.entries[1].window.length).toBe(3);
  });

  it('prefers the earlier start on an equal average and length', () => {
    const ranking = rankWindows(
      [candidate('later', flat(15, 5, 80)), candidate('sooner', flat(10, 5, 80))],
      LEAVE,
    );
    expect(rankedKeys(ranking)).toEqual(['sooner', 'later']);
  });

  it('falls back to place key so identical windows never shuffle', () => {
    const ranking = rankWindows(
      [candidate('zurich', flat(10, 5, 80)), candidate('athens', flat(10, 5, 80))],
      LEAVE,
    );
    expect(rankedKeys(ranking)).toEqual(['athens', 'zurich']);
  });

  it('gives the same order whatever order the places arrive in', () => {
    const places = [
      candidate('faro', flat(10, 6, 88)),
      candidate('nice', flat(10, 6, 88)),
      candidate('split', flat(11, 6, 88)),
      candidate('oslo', flat(10, 6, 70)),
    ];
    const shuffled = [places[2], places[0], places[3], places[1]];
    expect(rankedKeys(rankWindows(shuffled, LEAVE))).toEqual(rankedKeys(rankWindows(places, LEAVE)));
  });
});

describe('rankWindows range constraint', () => {
  it('never picks days outside the requested range', () => {
    // Sunnier stretches sit on both sides of the range; only 10-14 may be used.
    const days = [...flat(6, 4, 99), ...flat(10, 5, 80), ...flat(15, 4, 99)];
    const ranking = rankWindows([candidate('faro', days)], {
      startDate: '2026-08-10',
      endDate: '2026-08-14',
    });
    expect(ranking.entries[0].window).toEqual({
      startDate: '2026-08-10',
      endDate: '2026-08-14',
      avgScore: 80,
      length: 5,
    });
  });

  it('never bridges a gap in the middle of the range', () => {
    // 08-13 absent: bridging 08-12 + 08-14 would average 95 and win.
    const days = [...augEntries(10, [60, 70, 95]), ...augEntries(14, [95, 60])];
    const ranking = rankWindows([candidate('faro', days)], LEAVE);
    expect(ranking.entries[0].window).toEqual({
      startDate: '2026-08-11',
      endDate: '2026-08-12',
      avgScore: 82.5,
      length: 2,
    });
  });

  it('swaps an inverted range and echoes what it answered', () => {
    const places = [candidate('faro', flat(10, 6, 88))];
    const inverted = rankWindows(places, { startDate: '2026-08-24', endDate: '2026-08-10' });
    expect(inverted.range).toEqual(LEAVE);
    expect(inverted.entries).toEqual(rankWindows(places, LEAVE).entries);
  });

  it('counts one calendar day once even when the input repeats it', () => {
    const withDuplicate = [{ date: '2026-08-10', score: 100 }, ...augEntries(10, [100, 60, 60, 60, 60])];
    const clean = augEntries(10, [100, 60, 60, 60, 60]);
    expect(rankWindows([candidate('faro', withDuplicate)], LEAVE)).toEqual(
      rankWindows([candidate('faro', clean)], LEAVE),
    );
  });
});

describe('rankWindows coverage reporting', () => {
  it('reports partial coverage when the range runs past the forecast horizon', () => {
    // 16-day horizon from 08-05 stops at 08-20; the leave range runs to 08-24.
    const ranking = rankWindows([candidate('faro', flat(5, 16, 85))], LEAVE);
    expect(ranking.status).toBe('partial');
    expect(ranking.coverage).toEqual({
      requestedDays: 15,
      coveredDays: 11,
      firstCoveredDate: '2026-08-10',
      lastCoveredDate: '2026-08-20',
    });
    expect(ranking.entries[0].coverage).toEqual(ranking.coverage);
  });

  it('reports full coverage when every requested day is scoreable', () => {
    const ranking = rankWindows([candidate('faro', flat(10, 15, 85))], LEAVE);
    expect(ranking.status).toBe('covered');
    expect(ranking.coverage.coveredDays).toBe(15);
  });

  it('unions coverage across places so the UI can say how far forecasts reach', () => {
    const ranking = rankWindows(
      [candidate('faro', flat(10, 4, 85)), candidate('nice', flat(12, 5, 85))],
      LEAVE,
    );
    expect(ranking.coverage).toEqual({
      requestedDays: 15,
      coveredDays: 7,
      firstCoveredDate: '2026-08-10',
      lastCoveredDate: '2026-08-16',
    });
    expect(ranking.entries.map((entry) => entry.coverage.coveredDays)).toEqual([5, 4]);
  });

  it('ranks nothing and says beyond-forecast for a range past the horizon', () => {
    const ranking = rankWindows([candidate('faro', flat(10, 16, 95))], {
      startDate: '2026-09-01',
      endDate: '2026-09-10',
    });
    expect(ranking.entries).toEqual([]);
    expect(ranking.status).toBe('beyond-forecast');
    expect(ranking.unranked.map((entry) => entry.reason)).toEqual(['no-data']);
    expect(ranking.coverage.coveredDays).toBe(0);
    expect(ranking.coverage.requestedDays).toBe(10);
  });

  it('ranks nothing and says before-forecast for a range already in the past', () => {
    const ranking = rankWindows([candidate('faro', flat(10, 16, 95))], {
      startDate: '2026-07-01',
      endDate: '2026-07-10',
    });
    expect(ranking.entries).toEqual([]);
    expect(ranking.status).toBe('before-forecast');
    expect(ranking.unranked[0].coverage.firstCoveredDate).toBeNull();
  });

  it('says uncovered when there is no forecast data at all to compare against', () => {
    expect(rankWindows([], LEAVE).status).toBe('uncovered');
    expect(rankWindows([candidate('faro', [])], LEAVE).status).toBe('uncovered');
    expect(rankWindows([candidate('faro', augEntries(10, [null, null]))], LEAVE).status).toBe(
      'uncovered',
    );
  });

  it('refuses a malformed range instead of guessing at one', () => {
    const range = { startDate: 'soon', endDate: '2026-08-24' };
    const ranking = rankWindows([candidate('faro', flat(10, 6, 95))], range);
    expect(ranking.range).toEqual(range);
    expect(ranking.entries).toEqual([]);
    expect(ranking.status).toBe('uncovered');
    expect(ranking.coverage.requestedDays).toBe(0);
    expect(ranking.unranked.map((entry) => entry.reason)).toEqual(['no-data']);
  });
});

describe('rankWindows suppression', () => {
  it('returns an empty ranking when every place is below the floor', () => {
    const ranking = rankWindows(
      [candidate('faro', flat(10, 6, 54)), candidate('nice', flat(10, 6, 40))],
      LEAVE,
    );
    expect(ranking.entries).toEqual([]);
    expect(ranking.unranked.map((entry) => entry.reason)).toEqual(['below-floor', 'below-floor']);
    // The days were there, so coverage stays honest even with nothing ranked.
    expect(ranking.status).toBe('partial');
    expect(ranking.coverage.coveredDays).toBe(6);
  });

  it('keeps a window averaging exactly the floor', () => {
    const ranking = rankWindows([candidate('faro', flat(10, 5, 55))], LEAVE);
    expect(ranking.entries[0].window.avgScore).toBe(55);
  });

  it('separates "not forecast yet" from "no run long enough" from "too grim"', () => {
    const ranking = rankWindows(
      [
        candidate('missing', augEntries(10, [null, null, null])),
        candidate('scattered', [...augEntries(10, [95]), ...augEntries(12, [95]), ...augEntries(14, [95])]),
        candidate('grim', flat(10, 6, 30)),
      ],
      LEAVE,
    );
    expect(ranking.entries).toEqual([]);
    expect(ranking.unranked.map((entry) => [entry.key, entry.reason])).toEqual([
      ['missing', 'no-data'],
      ['scattered', 'no-window'],
      ['grim', 'below-floor'],
    ]);
  });

  it('ranks a place with only four scoreable days, unlike the whole-forecast path', () => {
    // bestWindow suppresses under 5 scoreable days; inside a user range those
    // four days can be full coverage, so the range path must still answer.
    const days = flat(10, 4, 85);
    expect(bestWindow(days)).toBeNull();
    const ranking = rankWindows([candidate('faro', days)], {
      startDate: '2026-08-10',
      endDate: '2026-08-13',
    });
    expect(ranking.status).toBe('covered');
    expect(ranking.entries[0].window.length).toBe(4);
  });
});

describe('rankWindows short ranges', () => {
  it('ranks nothing for a single-day range under the default lengths', () => {
    const ranking = rankWindows([candidate('faro', flat(10, 6, 95))], {
      startDate: '2026-08-10',
      endDate: '2026-08-10',
    });
    expect(ranking.entries).toEqual([]);
    expect(ranking.unranked[0].reason).toBe('no-window');
    expect(ranking.status).toBe('covered');
  });

  it('ranks a single-day range when the caller asks for one-day windows', () => {
    const ranking = rankWindows(
      [candidate('faro', flat(10, 6, 95))],
      { startDate: '2026-08-10', endDate: '2026-08-10' },
      [1],
    );
    expect(ranking.entries[0].window).toEqual({
      startDate: '2026-08-10',
      endDate: '2026-08-10',
      avgScore: 95,
      length: 1,
    });
  });

  it('ranks nothing when the range is shorter than the shortest window', () => {
    const ranking = rankWindows(
      [candidate('faro', flat(10, 6, 95))],
      { startDate: '2026-08-10', endDate: '2026-08-11' },
      [3, 4],
    );
    expect(ranking.entries).toEqual([]);
    expect(ranking.unranked[0].reason).toBe('no-window');
  });

  it('ranks nothing when no usable window length is given', () => {
    const places = [candidate('faro', flat(10, 6, 95))];
    expect(rankWindows(places, LEAVE, []).entries).toEqual([]);
    expect(rankWindows(places, LEAVE, [0, -2, 1.5]).entries).toEqual([]);
  });
});

describe('rankWindows comparability', () => {
  it('does not penalise a place for having fewer covered days', () => {
    // Two covered days at 95 outrank five at 90 on the number shown, and the
    // thinner coverage is on the entry for the UI to flag.
    const ranking = rankWindows(
      [candidate('thin', flat(10, 2, 95)), candidate('full', flat(10, 5, 90))],
      LEAVE,
    );
    expect(rankedKeys(ranking)).toEqual(['thin', 'full']);
    expect(ranking.entries[0].coverage.coveredDays).toBe(2);
    expect(ranking.entries[1].coverage.coveredDays).toBe(5);
  });

  it('searches the same lengths for every place regardless of coverage', () => {
    const ranking = rankWindows(
      [candidate('thin', flat(10, 3, 80)), candidate('full', flat(10, 15, 80))],
      LEAVE,
    );
    // Same average, so only the length the data allows separates them.
    expect(ranking.entries.map((entry) => entry.window.length)).toEqual([5, 3]);
  });
});

describe('rankWindows window rule', () => {
  it('prefers a near-best longer window inside the closeness margin', () => {
    // Best 2-day is 96 (11-12); the 3-day 11-13 averages 94 - within 3 points,
    // so the longer good stretch wins inside the range path too.
    const days = augEntries(10, [80, 96, 96, 90, 80, 60, 60]);
    const ranking = rankWindows([candidate('faro', days)], LEAVE);
    expect(ranking.entries[0].window).toEqual({
      startDate: '2026-08-11',
      endDate: '2026-08-13',
      avgScore: 94,
      length: 3,
    });
  });
});

describe('rankForecastWindows', () => {
  it('scores days exactly like the day strip (scoring reuse parity)', () => {
    const days = [0.2, 0.5, 0.9, 0.9, 0.9, 0.4, 0.7, 0.8].map((ratio, i) =>
      forecastDay(`2026-08-1${i}`, ratio),
    );
    const viaScoreDays = rankWindows(
      [candidate('faro', scoreDays(days).map((day) => ({ date: day.date, score: day.score })))],
      LEAVE,
    );
    expect(rankForecastWindows([{ key: 'faro', place: { name: 'faro' }, days }], LEAVE)).toEqual(
      viaScoreDays,
    );
    expect(viaScoreDays.entries).not.toEqual([]);
  });

  it('reorders places with the comfort profile', () => {
    const warm = [10, 11, 12, 13, 14].map((d) => forecastDay(`2026-08-${d}`, 0.6, 22));
    const freezing = [10, 11, 12, 13, 14].map((d) => forecastDay(`2026-08-${d}`, 1, -5));
    const places = [
      { key: 'warm', place: { name: 'warm' }, days: warm },
      { key: 'freezing', place: { name: 'freezing' }, days: freezing },
    ];
    expect(rankedKeys(rankForecastWindows(places, LEAVE))[0]).toBe('warm');
    expect(rankedKeys(rankForecastWindows(places, LEAVE, { idealMin: -10, idealMax: 20 }))[0]).toBe(
      'freezing',
    );
  });
});
