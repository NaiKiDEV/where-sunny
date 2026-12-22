import type { StyleSpecification } from 'maplibre-gl';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadBasemap, toNightStyle } from './basemap';

const STYLE: StyleSpecification = {
  version: 8,
  sources: { openmaptiles: { type: 'vector', url: 'https://example.test/planet' } },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#0c0c0c' } },
    {
      id: 'water',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'water',
      paint: { 'fill-color': '#1b1b1d', 'fill-antialias': true },
    },
    {
      id: 'landcover_wood',
      type: 'fill',
      source: 'openmaptiles',
      'source-layer': 'landcover',
      paint: { 'fill-color': '#202020', 'fill-pattern': 'wood-pattern' },
    },
    {
      id: 'place_city',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'place',
      layout: { 'text-size': 10, 'text-field': ['get', 'name'], 'icon-image': 'circle-11' },
      paint: { 'text-color': '#656565' },
    },
    {
      id: 'boundary_country',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'boundary',
      filter: ['==', ['get', 'admin_level'], 2],
    },
    {
      id: 'something_new',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'unknown',
      paint: { 'line-color': '#123456' },
    },
  ],
};

function paintOf(style: StyleSpecification, id: string): Record<string, unknown> {
  return (style.layers.find((l) => l.id === id)?.paint ?? {}) as Record<string, unknown>;
}

function respondWith(ok: (url: string) => boolean) {
  const fetchMock = vi.fn(async (url: string) => ({
    ok: ok(url),
    status: ok(url) ? 200 : 503,
    json: async () => STYLE,
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe('toNightStyle', () => {
  it('separates water from land and keeps unrelated paint', () => {
    const night = toNightStyle(STYLE);
    const water = paintOf(night, 'water');
    expect(water['fill-color']).not.toBe(paintOf(night, 'background')['background-color']);
    expect(water['fill-color']).not.toBe('#1b1b1d');
    expect(water['fill-antialias']).toBe(true);
  });

  it('enlarges city labels without dropping the rest of the layout', () => {
    const city = toNightStyle(STYLE).layers.find((l) => l.id === 'place_city');
    const layout = city?.layout as Record<string, unknown>;
    expect(layout['text-size']).not.toBe(10);
    expect(layout['text-field']).toEqual(['get', 'name']);
  });

  it('drops the city icon the sprite does not ship', () => {
    const city = toNightStyle(STYLE).layers.find((l) => l.id === 'place_city');
    expect(city?.layout).not.toHaveProperty('icon-image');
  });

  it('paints woodland flat because its pattern is not in the sprite', () => {
    const wood = paintOf(toNightStyle(STYLE), 'landcover_wood');
    expect(wood).not.toHaveProperty('fill-pattern');
    expect(wood['fill-color']).not.toBe('#202020');
  });

  it('hides maritime borders while keeping the original filter', () => {
    const border = toNightStyle(STYLE).layers.find((l) => l.id === 'boundary_country');
    expect(border && 'filter' in border && border.filter).toEqual([
      'all',
      ['==', ['get', 'admin_level'], 2],
      ['!=', ['get', 'maritime'], 1],
    ]);
  });

  it('leaves layers it does not recognise alone', () => {
    expect(paintOf(toNightStyle(STYLE), 'something_new')).toEqual({ 'line-color': '#123456' });
  });

  it('does not mutate the source style', () => {
    const before = structuredClone(STYLE);
    toNightStyle(STYLE);
    expect(STYLE).toEqual(before);
  });
});

describe('loadBasemap', () => {
  it('recolours only the dark style', async () => {
    respondWith(() => true);
    expect((await loadBasemap('light', null)).style).toEqual(STYLE);
    expect((await loadBasemap('dark', null)).style).not.toEqual(STYLE);
  });

  it('falls back to the light style when dark is unavailable', async () => {
    const fetchMock = respondWith((url) => url.endsWith('liberty'));
    expect((await loadBasemap('dark', 'light')).theme).toBe('light');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects without a fallback so the current map stays up', async () => {
    respondWith(() => false);
    await expect(loadBasemap('dark', null)).rejects.toThrow('503');
  });
});
