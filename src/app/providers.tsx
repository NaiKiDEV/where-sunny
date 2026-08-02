import type { ReactNode } from 'react';
import { QueryClient } from '@tanstack/react-query';
import {
  PersistQueryClientProvider,
  type PersistedClient,
  type Persister,
} from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { del, get, set } from 'idb-keyval';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const FORECAST_STALE_MS = 2 * HOUR_MS;
const FORECAST_GC_MS = 6 * HOUR_MS;

/**
 * How long a restored entry may still be shown, per query family. Weather is
 * capped hard - a day-old forecast presented as current is the worst thing
 * this app could do - while genuinely immutable answers (ten-year normals,
 * last year's public holidays, an encyclopedia blurb, road geometry) are worth
 * carrying across sessions rather than re-fetching on every cold start.
 */
const RESTORE_MAX_AGE_MS = new Map<string, number>([
  ['forecasts', FORECAST_GC_MS],
  ['forecasts-pins', FORECAST_GC_MS],
  ['climate-normals', 365 * DAY_MS],
  ['holidays', 30 * DAY_MS],
  ['longWeekends', 30 * DAY_MS],
  ['guide', 30 * DAY_MS],
  ['poi', 30 * DAY_MS],
  ['drive-route', 30 * DAY_MS],
]);

/**
 * Per-family entry caps. Every one of these is keyed by coordinate or country,
 * so without a bound the stored blob grows by one record for every location the
 * user ever opens, forever. Newest-written wins.
 */
const MAX_ENTRIES = new Map<string, number>([
  ['climate-normals', 30],
  ['holidays', 30],
  ['longWeekends', 30],
  ['guide', 40],
  ['poi', 40],
  ['drive-route', 40],
]);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: FORECAST_STALE_MS,
      gcTime: FORECAST_GC_MS,
      retry: 1,
      // focus refetch respects staleTime, so a long-lived PWA tab picks up
      // fresh forecasts when re-opened without hammering the API meanwhile
      refetchOnWindowFocus: true,
    },
  },
});

function familyOf(query: { queryKey: readonly unknown[] }): string {
  return typeof query.queryKey[0] === 'string' ? query.queryKey[0] : '';
}

/**
 * Drops entries past their family's age budget and trims each capped family to
 * its newest N. Applied on both write and read: on write it bounds the stored
 * blob, on read it enforces freshness independently per family - which the
 * single global `maxAge` cannot do, since one timestamp for the whole blob
 * either keeps day-old forecasts or throws away immutable normals with them.
 */
export function pruneClient(client: PersistedClient, now: number): PersistedClient {
  const fresh = client.clientState.queries.filter((query) => {
    const maxAge = RESTORE_MAX_AGE_MS.get(familyOf(query));
    return maxAge !== undefined && now - query.state.dataUpdatedAt <= maxAge;
  });

  const kept = new Set(fresh);
  for (const [family, limit] of MAX_ENTRIES) {
    const inFamily = fresh.filter((query) => familyOf(query) === family);
    if (inFamily.length <= limit) continue;
    inFamily
      .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
      .slice(limit)
      .forEach((query) => kept.delete(query));
  }

  return {
    ...client,
    clientState: { ...client.clientState, queries: fresh.filter((query) => kept.has(query)) },
  };
}

const storagePersister = createAsyncStoragePersister({
  key: 'where-sunny-query-cache',
  storage: {
    getItem: async (key) => ((await get<string>(key)) ?? null),
    setItem: (key, value) => set(key, value),
    removeItem: (key) => del(key),
  },
});

const persister: Persister = {
  persistClient: (client) => storagePersister.persistClient(pruneClient(client, Date.now())),
  removeClient: () => storagePersister.removeClient(),
  restoreClient: async () => {
    const client = await storagePersister.restoreClient();
    return client && pruneClient(client, Date.now());
  },
};

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        // The blob-wide bound is off because it cannot distinguish a forecast
        // from a ten-year average; pruneClient enforces per-family ages instead.
        maxAge: Infinity,
        buster: 'v2',
        dehydrateOptions: {
          // The bundled datasets (cities, airports, country names) are left out
          // on purpose - the service worker already caches those at the HTTP
          // layer, so persisting them here would just store them twice.
          shouldDehydrateQuery: (query) =>
            query.state.status === 'success' && RESTORE_MAX_AGE_MS.has(familyOf(query)),
        },
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
