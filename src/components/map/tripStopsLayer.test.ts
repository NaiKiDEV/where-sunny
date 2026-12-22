import { describe, expect, it } from 'vitest';
import { scoreColor } from '../../lib/scoreColor';
import { tripStopFeatures } from './tripStopsLayer';

const stop = (key: string, score: number | null) => ({ key, name: key, lat: 1, lon: 2, score });

describe('tripStopFeatures', () => {
  it('numbers stops in visiting order', () => {
    const { features } = tripStopFeatures([stop('a', 80), stop('b', 20)], '#000', '#fff');
    expect(features.map((f) => [f.properties?.key, f.properties?.number])).toEqual([
      ['a', '1'],
      ['b', '2'],
    ]);
  });

  it('colours a scored stop by its band and an unforecast one neutrally', () => {
    const { features } = tripStopFeatures([stop('a', 0), stop('b', null)], '#abc', '#def');
    expect(features[0].properties?.color).toBe(scoreColor(0));
    expect(features[1].properties).toMatchObject({ color: '#abc', text: '#def' });
  });
});
