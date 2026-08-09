import { haversineKm } from '../geo';
import type { LatLon } from '../types';

const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving';
const COORD_DECIMALS = 4;
const MAX_DRIVE_CHAIN_KM = 2000;

const SECONDS_PER_MINUTE = 60;
const METERS_PER_KM = 1000;

export interface DriveLeg {
  minutes: number;
  km: number;
}

export type RouteGeometry = [number, number][];

export interface DriveRoute {
  legs: DriveLeg[];
  totalMinutes: number;
  totalKm: number;
  geometry: RouteGeometry | null;
}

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

export function driveCoordKey(coords: LatLon[]): string {
  return coords
    .map((c) => `${c.lon.toFixed(COORD_DECIMALS)},${c.lat.toFixed(COORD_DECIMALS)}`)
    .join(';');
}

export function buildDriveRouteUrl(coords: LatLon[]): string {
  assertRoutable(coords);
  return `${OSRM_BASE}/${driveCoordKey(coords)}?overview=simplified&geometries=geojson`;
}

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
  return positions.length >= 2 ? positions : null;
}

function toMinutes(seconds: number): number {
  return Math.round(seconds / SECONDS_PER_MINUTE);
}

function toKm(meters: number): number {
  return Math.round((meters / METERS_PER_KM) * 10) / 10;
}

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
