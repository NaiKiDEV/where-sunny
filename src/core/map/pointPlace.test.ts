import { describe, expect, it } from 'vitest';
import { buildPointPlace, coordinateLabel } from './pointPlace';

describe('coordinateLabel', () => {
  it('formats hemispheres with one decimal', () => {
    expect(coordinateLabel(43.51, 16.44)).toBe('43.5°N, 16.4°E');
    expect(coordinateLabel(-33.87, -70.66)).toBe('33.9°S, 70.7°W');
  });
});

describe('buildPointPlace', () => {
  it('derives a stable key from coords rounded to ~100 m', () => {
    const a = buildPointPlace(43.5089, 16.4392);
    const b = buildPointPlace(43.5091, 16.4388);
    // Same 3-decimal bucket -> same key, so nearby presses reuse one preview.
    expect(a.key).toBe('pt:43.509,16.439');
    expect(b.key).toBe(a.key);
  });

  it('falls back to a coordinate name when no label is given', () => {
    const place = buildPointPlace(51.5, -0.12);
    expect(place.name).toBe('51.5°N, 0.1°W');
    expect(place.kind).toBe('pin');
    expect(place.country).toBe('');
    expect(place.population).toBe(0);
    expect(place.countryCode).toBeUndefined();
  });

  it('uses a basemap label name and passes through country/code when present', () => {
    const place = buildPointPlace(43.51, 16.44, {
      name: 'Split',
      country: 'Croatia',
      countryCode: 'hr',
    });
    expect(place.name).toBe('Split');
    expect(place.country).toBe('Croatia');
    expect(place.countryCode).toBe('HR');
  });

  it('ignores a blank label name and keeps the coordinate fallback', () => {
    const place = buildPointPlace(10, 20, { name: '   ' });
    expect(place.name).toBe('10.0°N, 20.0°E');
  });
});
