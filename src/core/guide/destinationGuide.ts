import {
  buildGeoSearchUrl,
  mediaWikiApiUrl,
  pageUrl,
  parseGeoSearch,
  type GeoSearchHit,
} from '../mediawiki';
import type { LatLon } from '../types';

const WIKIVOYAGE_HOST = 'en.wikivoyage.org';
const DEFAULT_LANG = 'en';
const GEOSEARCH_RADIUS_M = 10_000;
const MAX_HIT_DISTANCE_M = 5_000;
const EXTRACT_SENTENCES = 3;
const THUMB_SIZE = 480;
const MAX_EXTRACT_CHARS = 600;

export type GuideSource = 'wikivoyage' | 'wikipedia';

export interface DestinationGuide {
  extract: string;
  thumbnail?: string;
  sourceUrl: string;
  source: GuideSource;
}

export interface GuideTarget extends LatLon {
  name: string;
}

export interface FetchGuideOptions {
  lang?: string;
  fetchImpl?: typeof fetch;
}

interface GuidePage {
  pageid?: number;
  title?: string;
  extract?: string;
  thumbnail?: { source?: string };
  pageprops?: { disambiguation?: string };
  missing?: string | boolean;
}

export function buildGuideContentUrl(host: string, title: string): string {
  return mediaWikiApiUrl(host, {
    action: 'query',
    titles: title,
    redirects: '1',
    prop: 'extracts|pageimages|pageprops',
    ppprop: 'disambiguation',
    exintro: '1',
    explaintext: '1',
    exsentences: String(EXTRACT_SENTENCES),
    pithumbsize: String(THUMB_SIZE),
  });
}

export function districtRootTitle(title: string): string {
  const slash = title.indexOf('/');
  return slash > 0 ? title.slice(0, slash) : title;
}

export function parseGuidePage(json: unknown): GuidePage | null {
  const pages = (json as { query?: { pages?: Record<string, GuidePage> } } | null)?.query?.pages;
  const page = pages ? Object.values(pages)[0] : undefined;
  return page ?? null;
}

export function isUsableGuidePage(
  page: GuidePage | null,
): page is GuidePage & { pageid: number; extract: string } {
  if (!page || page.missing !== undefined) return false;
  if (typeof page.pageid !== 'number') return false;
  const extract = page.extract?.trim();
  if (!extract) return false;
  if (page.pageprops?.disambiguation !== undefined) return false;
  return !/\bmay (also )?refer to\b/i.test(extract.slice(0, 120));
}

export function clampExtract(extract: string, maxChars = MAX_EXTRACT_CHARS): string {
  const text = extract.trim();
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  return lastStop > 0 ? cut.slice(0, lastStop + 1) : `${cut.trimEnd()}...`;
}

function toGuide(
  page: GuidePage & { pageid: number; extract: string },
  host: string,
  source: GuideSource,
): DestinationGuide {
  return {
    extract: clampExtract(page.extract),
    thumbnail: page.thumbnail?.source,
    sourceUrl: pageUrl(host, page.pageid),
    source,
  };
}

async function fetchJson(url: string, fetchImpl: typeof fetch): Promise<unknown | null> {
  const res = await fetchImpl(url);
  if (!res.ok) return null;
  return res.json();
}

async function fetchGuidePage(
  host: string,
  title: string,
  fetchImpl: typeof fetch,
): Promise<GuidePage | null> {
  const json = await fetchJson(buildGuideContentUrl(host, title), fetchImpl);
  return json === null ? null : parseGuidePage(json);
}

async function fetchTopGeoHit(
  host: string,
  coords: LatLon,
  fetchImpl: typeof fetch,
): Promise<GeoSearchHit | null> {
  const json = await fetchJson(buildGeoSearchUrl(host, coords, GEOSEARCH_RADIUS_M, 1), fetchImpl);
  const hit = json === null ? undefined : parseGeoSearch(json)[0];
  if (!hit || typeof hit.title !== 'string') return null;
  if ((hit.dist ?? Number.POSITIVE_INFINITY) > MAX_HIT_DISTANCE_M) return null;
  return hit;
}

export async function fetchGuide(
  place: GuideTarget,
  opts: FetchGuideOptions = {},
): Promise<DestinationGuide | null> {
  const { lang = DEFAULT_LANG, fetchImpl = fetch } = opts;

  const wvHit = await fetchTopGeoHit(WIKIVOYAGE_HOST, place, fetchImpl);
  if (wvHit?.title) {
    const page = await fetchGuidePage(WIKIVOYAGE_HOST, districtRootTitle(wvHit.title), fetchImpl);
    if (isUsableGuidePage(page)) return toGuide(page, WIKIVOYAGE_HOST, 'wikivoyage');
  }

  const wvTitled = await fetchGuidePage(WIKIVOYAGE_HOST, place.name, fetchImpl);
  if (isUsableGuidePage(wvTitled)) return toGuide(wvTitled, WIKIVOYAGE_HOST, 'wikivoyage');

  const wikipediaHost = `${lang}.wikipedia.org`;
  const wpTitled = await fetchGuidePage(wikipediaHost, place.name, fetchImpl);
  if (isUsableGuidePage(wpTitled)) return toGuide(wpTitled, wikipediaHost, 'wikipedia');

  return null;
}
