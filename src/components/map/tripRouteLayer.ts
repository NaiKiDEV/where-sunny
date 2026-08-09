import type { Feature } from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { RouteGeometry } from '../../core/routing/osrm';
import type { LatLon } from '../../core/types';

const TRIP_ROUTE_SOURCE = 'trip-route';
const TRIP_ROUTE_CASING_LAYER = 'trip-route-casing';
const TRIP_ROUTE_LAYER = 'trip-route-line';

const ROUTE_CASING = '#fffdf7';
const ROUTE_LINE = '#e79514';

const EMPTY_LINE: Feature = {
  type: 'Feature',
  geometry: { type: 'LineString', coordinates: [] },
  properties: {},
};

function lineFeature(coordinates: [number, number][]): Feature {
  return {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates },
    properties: {},
  };
}

function toLine(chain: LatLon[] | null, routed: RouteGeometry | null): Feature {
  if (routed && routed.length >= 2) return lineFeature(routed);
  if (!chain || chain.length < 2) return EMPTY_LINE;
  return lineFeature(chain.map((c) => [c.lon, c.lat]));
}

export function updateTripRoute(
  map: MapLibreMap,
  chain: LatLon[] | null,
  routed: RouteGeometry | null = null,
): void {
  const data = toLine(chain, routed);
  const source = map.getSource(TRIP_ROUTE_SOURCE) as GeoJSONSource | undefined;
  if (source) {
    source.setData(data as never);
    return;
  }
  if (!chain || chain.length < 2) return; // nothing to draw yet

  map.addSource(TRIP_ROUTE_SOURCE, { type: 'geojson', data: data as never });
  map.addLayer({
    id: TRIP_ROUTE_CASING_LAYER,
    type: 'line',
    source: TRIP_ROUTE_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ROUTE_CASING,
      'line-width': ['interpolate', ['linear'], ['zoom'], 8, 6, 15, 13] as never,
      'line-opacity': 0.9,
    },
  });
  map.addLayer({
    id: TRIP_ROUTE_LAYER,
    type: 'line',
    source: TRIP_ROUTE_SOURCE,
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': ROUTE_LINE,
      'line-width': ['interpolate', ['linear'], ['zoom'], 8, 3, 15, 7] as never,
      'line-opacity': 0.95,
    },
  });
}

export function removeTripRoute(map: MapLibreMap): void {
  for (const id of [TRIP_ROUTE_LAYER, TRIP_ROUTE_CASING_LAYER]) {
    if (map.getLayer(id)) map.removeLayer(id);
  }
  if (map.getSource(TRIP_ROUTE_SOURCE)) map.removeSource(TRIP_ROUTE_SOURCE);
}
