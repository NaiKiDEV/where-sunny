import type { LatLon } from '../../core/types';
import type { FitPadding } from './radiusLayer';

const TILE_SIZE = 512;
const MAX_FIT_ZOOM = 10;
const MIN_AVAILABLE_PX = 80;

const mercatorY = (lat: number): number =>
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);

const latFromMercatorY = (y: number): number =>
  (360 / Math.PI) * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - 90;

export interface TripFit {
  center: [number, number];
  zoom: number;
}

export function fitTrip(
  coords: LatLon[],
  viewport: { width: number; height: number },
  padding: FitPadding,
): TripFit | null {
  if (coords.length === 0) return null;
  const lons = coords.map((c) => c.lon);
  const ys = coords.map((c) => mercatorY(c.lat));
  const west = Math.min(...lons);
  const east = Math.max(...lons);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);

  const width = Math.max(MIN_AVAILABLE_PX, viewport.width - padding.left - padding.right);
  const height = Math.max(MIN_AVAILABLE_PX, viewport.height - padding.top - padding.bottom);
  const zoomX = Math.log2(width / (TILE_SIZE * ((east - west) / 360)));
  const zoomY = Math.log2(height / (TILE_SIZE * (bottom - top)));

  return {
    center: [(west + east) / 2, latFromMercatorY((top + bottom) / 2)],
    zoom: Math.max(0, Math.min(zoomX, zoomY, MAX_FIT_ZOOM)),
  };
}
