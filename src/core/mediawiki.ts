import type { LatLon } from './types';

export const MAX_GEOSEARCH_RADIUS_M = 10_000;

export interface GeoSearchHit {
  pageid?: number;
  title?: string;
  lat?: number;
  lon?: number;
  dist?: number;
}

export function mediaWikiApiUrl(host: string, params: Record<string, string>): string {
  const search = new URLSearchParams({ ...params, format: 'json', origin: '*' });
  return `https://${host}/w/api.php?${search}`;
}

export function buildGeoSearchUrl(
  host: string,
  coords: LatLon,
  radiusM: number,
  limit: number,
): string {
  return mediaWikiApiUrl(host, {
    action: 'query',
    list: 'geosearch',
    gscoord: `${coords.lat}|${coords.lon}`,
    gsradius: String(Math.min(Math.round(radiusM), MAX_GEOSEARCH_RADIUS_M)),
    gslimit: String(limit),
  });
}

export function parseGeoSearch(json: unknown): GeoSearchHit[] {
  const parsed = json as { query?: { geosearch?: GeoSearchHit[] } } | null;
  return parsed?.query?.geosearch ?? [];
}

export function pageUrl(host: string, pageId: number): string {
  return `https://${host}/?curid=${pageId}`;
}
