import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { circleRing } from '../../core/geo';
import type { LatLon } from '../../core/types';
import type { Theme } from '../../lib/appearance';
import { EMPTY_COLLECTION } from './emptyCollection';
import { MAP_PALETTE } from './mapPalette';

const RADIUS_SOURCE = 'travel-radius';
const RADIUS_LAYER = 'travel-radius-line';

export interface FitPadding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export function addRadiusSource(map: MapLibreMap): void {
  map.addSource(RADIUS_SOURCE, { type: 'geojson', data: EMPTY_COLLECTION });
}

export function addRadiusLayer(map: MapLibreMap, theme: Theme): void {
  map.addLayer({
    id: RADIUS_LAYER,
    type: 'line',
    source: RADIUS_SOURCE,
    paint: {
      'line-color': MAP_PALETTE[theme].radius,
      'line-width': 1.5,
      'line-opacity': 0.55,
      'line-dasharray': [3, 3],
    },
  });
}

export function setRadiusVisible(map: MapLibreMap, visible: boolean): void {
  if (map.getLayer(RADIUS_LAYER)) {
    map.setLayoutProperty(RADIUS_LAYER, 'visibility', visible ? 'visible' : 'none');
  }
}

export function updateRadius(map: MapLibreMap, center: LatLon, radiusKm: number): void {
  const source = map.getSource<GeoJSONSource>(RADIUS_SOURCE);
  if (!source) return;
  source.setData({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: circleRing(center, radiusKm) },
    properties: {},
  });
}

export function fitToRadius(map: MapLibreMap, center: LatLon, radiusKm: number, padding: FitPadding): void {
  const ring = circleRing(center, radiusKm, 32);
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of ring) {
    minLon = Math.min(minLon, lon);
    minLat = Math.min(minLat, lat);
    maxLon = Math.max(maxLon, lon);
    maxLat = Math.max(maxLat, lat);
  }
  map.fitBounds(
    [
      [minLon, minLat],
      [maxLon, maxLat],
    ],
    { padding, duration: 900, maxZoom: 11 },
  );
}
