import { describe, expect, it } from 'vitest';
import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { pruneClient } from './providers';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const NOW = Date.UTC(2026, 6, 20, 12, 0, 0);


function query(queryKey: unknown[], ageMs: number) {
  return {
    queryKey,
    queryHash: JSON.stringify(queryKey),
    state: { data: null, dataUpdatedAt: NOW - ageMs },
  };
}

function keptKeys(queries: ReturnType<typeof query>[]): string[] {
  const client = {
    buster: 'v2',
    timestamp: NOW,
    clientState: { mutations: [], queries },
  } as unknown as PersistedClient;
  return pruneClient(client, NOW).clientState.queries.map((q) => q.queryHash);
}

describe('pruneClient', () => {
  it('keeps a forecast inside its six-hour budget', () => {
    expect(keptKeys([query(['forecasts', 'day', 1, 2, '20:x'], 5 * HOUR_MS)])).toHaveLength(1);
  });

  it('drops a forecast past six hours rather than presenting it as current', () => {
    expect(keptKeys([query(['forecasts', 'day', 1, 2, '20:x'], 7 * HOUR_MS)])).toEqual([]);
    expect(keptKeys([query(['forecasts-pins', 'a,b'], 25 * HOUR_MS)])).toEqual([]);
  });

  it('keeps climate normals across the six-hour forecast bound', () => {
    
    const kept = keptKeys([
      query(['climate-normals', '38.7', '-9.1'], 60 * DAY_MS),
      query(['forecasts', 'day', 1, 2, '20:x'], 60 * DAY_MS),
    ]);
    expect(kept).toEqual([JSON.stringify(['climate-normals', '38.7', '-9.1'])]);
  });

  it('keeps the other immutable families and drops everything unlisted', () => {
    const kept = keptKeys([
      query(['holidays', 'PT', [2026]], 10 * DAY_MS),
      query(['longWeekends', 'PT', [2026]], 10 * DAY_MS),
      query(['guide', 'c12', '38.72', '-9.14'], 10 * DAY_MS),
      query(['poi', '38.72', '-9.14'], 10 * DAY_MS),
      query(['drive-route', 'a;b'], 10 * DAY_MS),
      query(['hourly', 'c12'], 0),
      query(['models', 'c12'], 0),
      query(['forecast-preview', 'c12'], 0),
      query(['route-ahead', 'x'], 0),
      query(['cities'], 0),
      query(['airports'], 0),
    ]);
    expect(kept).toEqual([
      JSON.stringify(['holidays', 'PT', [2026]]),
      JSON.stringify(['longWeekends', 'PT', [2026]]),
      JSON.stringify(['guide', 'c12', '38.72', '-9.14']),
      JSON.stringify(['poi', '38.72', '-9.14']),
      JSON.stringify(['drive-route', 'a;b']),
    ]);
  });

  it('caps a coordinate-keyed family at its newest entries', () => {
    const normals = Array.from({ length: 35 }, (_, i) =>
      query(['climate-normals', String(i), '0.0'], i * HOUR_MS),
    );
    const kept = keptKeys(normals);
    expect(kept).toHaveLength(30);
    
    expect(kept).not.toContain(JSON.stringify(['climate-normals', '34', '0.0']));
    expect(kept).toContain(JSON.stringify(['climate-normals', '0', '0.0']));
  });

  it('caps the multi-megabyte forecast families at their three newest entries', () => {
    const days = Array.from({ length: 6 }, (_, i) =>
      query(['forecasts', 'day', i, 0, '20:x'], i * HOUR_MS),
    );
    const pins = Array.from({ length: 5 }, (_, i) => query(['forecasts-pins', String(i)], i * HOUR_MS));
    const kept = keptKeys([...days, ...pins]);
    expect(kept.filter((key) => key.startsWith('["forecasts",'))).toEqual([
      JSON.stringify(['forecasts', 'day', 0, 0, '20:x']),
      JSON.stringify(['forecasts', 'day', 1, 0, '20:x']),
      JSON.stringify(['forecasts', 'day', 2, 0, '20:x']),
    ]);
    expect(kept.filter((key) => key.startsWith('["forecasts-pins"'))).toEqual([
      JSON.stringify(['forecasts-pins', '0']),
      JSON.stringify(['forecasts-pins', '1']),
      JSON.stringify(['forecasts-pins', '2']),
    ]);
  });

  it('counts each capped family on its own', () => {
    const kept = keptKeys([
      ...Array.from({ length: 4 }, (_, i) => query(['forecasts', 'day', i, 0, 'x'], i * HOUR_MS)),
      query(['forecasts-pins', 'a'], 0),
      query(['poi', 'a'], 0),
    ]);
    expect(kept).toHaveLength(5);
  });

  it('leaves the surviving entries in their original order', () => {
    const kept = keptKeys([
      query(['poi', 'b'], 2 * HOUR_MS),
      query(['poi', 'a'], 1 * HOUR_MS),
    ]);
    expect(kept).toEqual([JSON.stringify(['poi', 'b']), JSON.stringify(['poi', 'a'])]);
  });
});
