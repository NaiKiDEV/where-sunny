import { describe, expect, it } from 'vitest';
import type { DestinationGuide } from '../../core/guide/destinationGuide';
import type { PointOfInterest } from '../../core/poi/wikipedia';
import type { DayConsensus } from '../../core/scoring/consensus';
import type { Place, ScoredDay, ScoredPlace } from '../../core/types';
import {
  buildAboutPreview,
  buildElevationText,
  buildGlanceStats,
  buildScorePreview,
  buildSeaAirSkyPreview,
  dayCellAriaLabel,
  driveTimeText,
  inPairs,
  pickSeaTemp,
  placeMetaLine,
} from './placeDetailModel';

const DAY: ScoredDay = {
  date: '2026-06-01',
  sunshineDuration: 9 * 3600,
  daylightDuration: 15 * 3600,
  cloudCoverMean: 20,
  precipProbMax: 12.4,
  tempMax: 24,
  tempMin: 14,
  weatherCode: 0,
  score: 82,
};

const PLACE: Place = {
  key: 'c:1',
  kind: 'city',
  name: 'Faro',
  country: 'Portugal',
  population: 0,
  lat: 37,
  lon: -8,
};

function poi(count: number): PointOfInterest[] {
  return Array.from({ length: count }, (_, i) => ({
    pageId: i,
    title: `P${i}`,
    lat: 0,
    lon: 0,
    distanceM: 100,
    url: '',
  }));
}

describe('inPairs', () => {
  it('groups stats two to a row, leaving a short last row', () => {
    const stats = ['a', 'b', 'c'].map((label) => ({ label, value: label }));
    expect(inPairs(stats).map((row) => row.map((s) => s.label))).toEqual([['a', 'b'], ['c']]);
    expect(inPairs([])).toEqual([]);
  });
});

describe('dayCellAriaLabel', () => {
  it('describes the weather, temperature and score', () => {
    const label = dayCellAriaLabel(DAY, 'c');
    expect(label).toContain('Clear sky, 24°C, sun score 82');
    expect(label).not.toContain('lower confidence');
  });

  it('appends the lower-confidence marker for outlook days', () => {
    expect(dayCellAriaLabel(DAY, 'f', true)).toMatch(/75°F, sun score 82, lower confidence$/);
  });
});

describe('buildElevationText', () => {
  it('is null without an elevation', () => {
    expect(buildElevationText(PLACE, 'metric')).toBeNull();
  });

  it('shows just the height for lowland', () => {
    expect(buildElevationText({ ...PLACE, elevation: 40 }, 'metric')).toBe('40 m');
  });

  it('prefixes a notable terrain label', () => {
    const text = buildElevationText({ ...PLACE, elevation: 3000 }, 'imperial');
    expect(text).toMatch(/ · 9,843 ft$/);
    expect(text).not.toBe('9,843 ft');
  });
});

describe('driveTimeText', () => {
  it('is null without a route', () => {
    expect(driveTimeText(undefined)).toBeNull();
  });

  it('says drive under an hour and by car from an hour up', () => {
    expect(driveTimeText(45)).toBe('45 min drive');
    expect(driveTimeText(60)).toBe('about 1 h by car');
    expect(driveTimeText(125)).toBe('about 2 h 05 min by car');
  });
});

describe('placeMetaLine', () => {
  const scored = { place: PLACE, distanceKm: 128.6, best: DAY } as ScoredPlace;
  const base = {
    scored,
    isHome: false,
    system: 'metric' as const,
    driveText: null,
    elevationText: null,
    countryName: undefined,
  };

  it('joins distance and best day, skipping empty parts', () => {
    const line = placeMetaLine(base);
    expect(line.startsWith('129 km away · best on ')).toBe(true);
    expect(line.split(' · ')).toHaveLength(2);
  });

  it('adds drive time, elevation and country in order', () => {
    const line = placeMetaLine({
      ...base,
      driveText: '1 h drive',
      elevationText: '40 m',
      countryName: 'Portugal',
    });
    const parts = line.split(' · ');
    expect(parts[0]).toBe('129 km away');
    expect(parts[1]).toBe('1 h drive');
    expect(parts.slice(3)).toEqual(['40 m', 'Portugal']);
  });

  it('names the starting point for home instead of a distance', () => {
    expect(placeMetaLine({ ...base, isHome: true }).startsWith('Your starting point · ')).toBe(
      true,
    );
  });
});

describe('pickSeaTemp', () => {
  const days = [
    { date: '2026-06-01', seaTempMax: null },
    { date: '2026-06-02', seaTempMax: 17 },
    { date: '2026-06-03', seaTempMax: 19 },
  ];

  it('prefers the active date', () => {
    expect(pickSeaTemp(days, '2026-06-03')).toBe(19);
  });

  it('falls back to the first day that has a reading', () => {
    expect(pickSeaTemp(days, '2026-06-01')).toBe(17);
  });

  it('is null with no data', () => {
    expect(pickSeaTemp(null, '2026-06-01')).toBeNull();
    expect(pickSeaTemp([{ date: '2026-06-01', seaTempMax: null }], '2026-06-01')).toBeNull();
  });
});

describe('buildGlanceStats', () => {
  const input = { day: DAY, seaTemp: null, unit: 'c' as const, system: 'metric' as const };

  it('always shows sunshine and rain chance', () => {
    expect(buildGlanceStats(input)).toEqual([
      { label: 'Sunshine', value: '9.0h' },
      { label: 'Rain chance', value: '12%' },
    ]);
  });

  it('adds optional stats in a stable order when present', () => {
    const stats = buildGlanceStats({
      ...input,
      day: { ...DAY, apparentTempMax: 26, uvIndexMax: 7, windMax: 19.6 },
      seaTemp: 18,
    });
    expect(stats.map((s) => s.label)).toEqual([
      'Sunshine',
      'Rain chance',
      'Feels like',
      'UV index',
      'Wind',
      'Sea',
    ]);
    expect(stats.find((s) => s.label === 'UV index')?.value).toBe('7 · High');
    expect(stats.find((s) => s.label === 'Wind')?.value).toBe('20 km/h');
    expect(stats.find((s) => s.label === 'Sea')?.value).toBe('18°C');
  });
});

describe('buildScorePreview', () => {
  it('lists at most three parts, largest magnitude first', () => {
    const preview = buildScorePreview(DAY, { idealMin: 18, idealMax: 26 });
    const parts = preview.split(' · ');
    expect(parts.length).toBeLessThanOrEqual(3);
    expect(parts.length).toBeGreaterThan(0);
    expect(parts[0]).toMatch(/^[A-Za-z ]+ [+-]?\d+/);
  });
});

describe('buildSeaAirSkyPreview', () => {
  const consensus = (modelCount: number): DayConsensus =>
    ({
      date: DAY.date,
      scores: Array.from({ length: modelCount }, () => ({})),
      level: 'high',
      modelCount,
    }) as unknown as DayConsensus;

  it('is undefined when there is nothing to say', () => {
    expect(buildSeaAirSkyPreview(null, undefined, 'c')).toBeUndefined();
    expect(buildSeaAirSkyPreview(null, consensus(1), 'c')).toBeUndefined();
  });

  it('combines water temperature with model agreement', () => {
    expect(buildSeaAirSkyPreview(18, consensus(3), 'c')).toBe('18°C water · 3 of 3 models agree');
  });

  it('shows water alone when fewer than two models contributed', () => {
    expect(buildSeaAirSkyPreview(18, consensus(1), 'c')).toBe('18°C water');
  });
});

describe('buildAboutPreview', () => {
  const guide = (extract: string) => ({ extract }) as DestinationGuide;

  it('is undefined with no guide and no nearby places', () => {
    expect(buildAboutPreview(null, [])).toBeUndefined();
  });

  it('keeps a short extract as is', () => {
    expect(buildAboutPreview(guide('A small port city.'), [])).toBe('A small port city.');
  });

  it('cuts a long extract at a word boundary with an ellipsis', () => {
    const extract = 'Faro is the capital of the Algarve and a gateway to the Ria Formosa lagoon';
    const preview = buildAboutPreview(guide(extract), []) as string;
    expect(preview.endsWith('...')).toBe(true);
    expect(preview.length).toBeLessThanOrEqual(63);
    expect(extract.startsWith(preview.slice(0, -3))).toBe(true);
    expect(extract[preview.length - 3]).toBe(' ');
  });

  it('counts nearby places, singular and plural', () => {
    expect(buildAboutPreview(null, poi(1))).toBe('1 place nearby');
    expect(buildAboutPreview(null, poi(4))).toBe('4 places nearby');
    expect(buildAboutPreview(guide('Short.'), poi(2))).toBe('Short. · 2 places nearby');
  });
});
