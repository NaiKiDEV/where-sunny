import { describe, expect, it } from 'vitest';
import { forecastQueryKey } from './forecastKeys';

describe('forecastQueryKey', () => {
  it('puts the scope first and the requested horizon last', () => {
    expect(forecastQueryKey('forecasts', ['road', 54.687, 25.28, '220:1a2b'], 7)).toEqual([
      'forecasts',
      'road',
      54.687,
      25.28,
      '220:1a2b',
      7,
    ]);
  });

  it('separates two horizons over otherwise identical inputs', () => {
    const parts = ['road', 54.687, 25.28, '220:1a2b'];
    expect(forecastQueryKey('forecasts', parts, 7)).not.toEqual(
      forecastQueryKey('forecasts', parts, 16),
    );
  });

  it('carries the horizon for every forecast scope in the app', () => {
    const keys = [
      forecastQueryKey('forecasts', ['road', 54.687, 25.28, '220:1a2b'], 14),
      forecastQueryKey('forecasts-pins', ['lt-vilnius,es-madrid'], 14),
      forecastQueryKey('forecast-preview', ['es-madrid'], 14),
      forecastQueryKey('trip-forecast', ['es-madrid,pt-lisbon'], 14),
    ];
    for (const key of keys) {
      expect(key[key.length - 1]).toBe(14);
    }
  });

  it('keeps an absent part positional so two queries cannot collapse onto one key', () => {
    expect(forecastQueryKey('forecast-preview', [undefined], 7)).toEqual([
      'forecast-preview',
      undefined,
      7,
    ]);
    expect(forecastQueryKey('forecast-preview', [undefined], 7)).not.toEqual(
      forecastQueryKey('forecast-preview', [], 7),
    );
  });
});
