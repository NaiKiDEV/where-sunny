/**
 * OSRM demo-server routing client (docs/plans/travel-ready.md §5). Free, no
 * key, CORS `*`. Fair use: fetch only from explicit one-shot surfaces (detail
 * open, trips view) and cache aggressively - never per result-grid item. One
 * request returns one leg per consecutive coordinate pair, so a whole trip is
 * a single call. OSRM paths take lon,lat order - the classic trap. Fetching
 * injects `fetchImpl` for tests; URL building and parsing are pure helpers.
 */
import { haversineKm } from '../geo';
import type { LatLon } from '../types';

const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving';
/** 4 dp ≈ 11 m - ample routing precision, stable cache keys. */
const COORD_DECIMALS = 4;
/** Straight-line chain length beyond which it's flight territory - skip the request. */
const MAX_DRIVE_CHAIN_KM = 2000;

const SECONDS_PER_MINUTE = 60;
const METERS_PER_KM = 1000;

export interface DriveLeg {
  minutes: number;
  km: number;
}

/**
 * The driven path as `[lon, lat]` positions - OSRM/GeoJSON order, ready to hand
 * straight to a MapLibre LineString without re-ordering.
 */
export type RouteGeometry = [number, number][];

export interface DriveRoute {
  legs: DriveLeg[];
  totalMinutes: number;
  totalKm: number;
  /**
   * The road the legs were measured along, or null when OSRM sent nothing
   * usable. Null is not a failure: the legs stay valid and callers fall back to
   * the straight-line chain rather than drawing nothing.
   */
  geometry: RouteGeometry | null;
}

/** Boundary validation for the routed URL: fail fast on malformed input. */
function assertRoutable(coords: LatLon[]): void {
  if (coords.length < 2) {
    throw new Error(`Drive route needs at least 2 coordinates, got ${coords.length}`);
  }
  for (const { lat, lon } of coords) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new Error(`Invalid coordinate (${lat}, ${lon}) - lat/lon must be finite numbers`);
    }
  }
}

/** Stable `lon,lat;lon,lat` path from 4-dp-rounded coords - shared by the URL and cache keys. */
export function driveCoordKey(coords: LatLon[]): string {
  return coords
    .map((c) => `${c.lon.toFixed(COORD_DECIMALS)},${c.lat.toFixed(COORD_DECIMALS)}`)
    .join(';');
}

/**
 * Routed URL for the chain. `overview=simplified` returns the driven road at
 * map-drawing detail so the line on the map is the same journey the panel's
 * distance and drive time describe - the two used to contradict each other,
 * with a straight leg cutting across water beside an accurate road distance.
 * `geometries=geojson` costs a few more bytes than polyline and saves shipping
 * a decoder. Same request count either way.
 */
export function buildDriveRouteUrl(coords: LatLon[]): string {
  assertRoutable(coords);
  return `${OSRM_BASE}/${driveCoordKey(coords)}?overview=simplified&geometries=geojson`;
}

/**
 * Whether a coordinate chain is plausibly drive-planning territory: at least
 * two finite coords whose summed straight-line distance stays within
 * 2,000 km. A gate, not a validator - malformed input answers false so
 * callers (the hook) simply skip the request.
 */
export function isWithinDriveRange(coords: LatLon[]): boolean {
  if (coords.length < 2) return false;
  if (coords.some(({ lat, lon }) => !Number.isFinite(lat) || !Number.isFinite(lon))) return false;
  let chainKm = 0;
  for (let i = 1; i < coords.length; i++) {
    chainKm += haversineKm(coords[i - 1], coords[i]);
  }
  return chainKm <= MAX_DRIVE_CHAIN_KM;
}

interface OsrmRouteJson {
  code?: string;
  routes?: {
    duration?: number; // seconds
    distance?: number; // meters
    legs?: { duration?: number; distance?: number }[];
    geometry?: unknown; // GeoJSON LineString with geometries=geojson
  }[];
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * A GeoJSON LineString from OSRM → `[lon, lat]` positions, or null for anything
 * else. Deliberately tolerant: geometry is decoration over the legs, so a
 * surprising shape degrades to "draw the straight line" instead of discarding
 * a perfectly good set of distances and drive times.
 */
export function parseRouteGeometry(value: unknown): RouteGeometry | null {
  if (typeof value !== 'object' || value === null) return null;
  const { type, coordinates } = value as { type?: unknown; coordinates?: unknown };
  if (type !== 'LineString' || !Array.isArray(coordinates)) return null;

  const positions: RouteGeometry = [];
  for (const position of coordinates) {
    if (!Array.isArray(position)) return null;
    const [lon, lat] = position;
    if (!isFiniteNumber(lon) || !isFiniteNumber(lat)) return null;
    positions.push([lon, lat]);
  }
  // A single point draws nothing; treat it as no geometry so callers fall back.
  return positions.length >= 2 ? positions : null;
}

function toMinutes(seconds: number): number {
  return Math.round(seconds / SECONDS_PER_MINUTE);
}

/** One decimal keeps short hops meaningful ("55.5 km") without false precision. */
function toKm(meters: number): number {
  return Math.round((meters / METERS_PER_KM) * 10) / 10;
}

/**
 * Route payload → DriveRoute, or null for anything OSRM-shaped-but-unusable:
 * `code !== "Ok"`, missing/empty routes, a leg count that doesn't match the
 * requested chain, or non-finite numbers. Totals come from the route-level
 * sums, not re-added rounded legs. A missing or malformed geometry only nulls
 * `geometry` - the timings and distances are what callers mostly need.
 */
export function parseDriveRoute(json: unknown, expectedLegs: number): DriveRoute | null {
  const body = json as OsrmRouteJson;
  if (body.code !== 'Ok') return null;
  const route = body.routes?.[0];
  if (!route || !isFiniteNumber(route.duration) || !isFiniteNumber(route.distance)) return null;
  if (!route.legs || route.legs.length !== expectedLegs) return null;

  const legs: DriveLeg[] = [];
  for (const leg of route.legs) {
    if (!isFiniteNumber(leg.duration) || !isFiniteNumber(leg.distance)) return null;
    legs.push({ minutes: toMinutes(leg.duration), km: toKm(leg.distance) });
  }
  return {
    legs,
    totalMinutes: toMinutes(route.duration),
    totalKm: toKm(route.distance),
    geometry: parseRouteGeometry(route.geometry),
  };
}

/**
 * Driven route across the coordinate chain, or null whenever OSRM can't
 * answer (non-OK HTTP, `code !== "Ok"`, leg-count mismatch, network failure)
 * - callers silently fall back to the existing straight-line display. Throws
 * only on boundary-invalid input (fewer than 2 coords, non-finite numbers).
 */
export async function fetchDriveRoute(
  coords: LatLon[],
  fetchImpl: typeof fetch = fetch,
): Promise<DriveRoute | null> {
  const url = buildDriveRouteUrl(coords); // validates before any I/O
  try {
    const res = await fetchImpl(url);
    if (!res.ok) return null;
    return parseDriveRoute(await res.json(), coords.length - 1);
  } catch {
    return null;
  }
}
