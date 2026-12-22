import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { Airport } from '../../core/airports/types';
import type { Theme } from '../../lib/appearance';
import { EMPTY_COLLECTION } from './emptyCollection';
import { PLACE_CIRCLES_LAYER } from './mapLayers';
import { MAP_PALETTE } from './mapPalette';

const AIRPORTS_SOURCE = 'airports';
export const AIRPORT_ICONS_LAYER = 'airport-icons';
const AIRPORT_LABELS_LAYER = 'airport-labels';
const AIRPORT_ICON = 'airport-plane';

const AIRPORT_DECLUTTER_MAX_ZOOM = 6;

const AIRPORT_LABEL_FILTER_QUIET = ['all', ['get', 'large'], ['!=', ['get', 'iata'], '']];
const AIRPORT_LABEL_FILTER_EMPHASIZED = ['!=', ['get', 'iata'], ''];

const PLANE_PX = 44;

function airportIconSize(emphasized: boolean): unknown[] {
  const lg = emphasized ? [0.62, 0.98] : [0.44, 0.68];
  const md = emphasized ? [0.5, 0.82] : [0.34, 0.5];
  return [
    'interpolate',
    ['linear'],
    ['zoom'],
    4,
    ['case', ['get', 'large'], lg[0], md[0]],
    9,
    ['case', ['get', 'large'], lg[1], md[1]],
  ];
}

function registerPlaneIcon(map: MapLibreMap, theme: Theme): void {
  if (map.hasImage(AIRPORT_ICON)) return;
  const canvas = document.createElement('canvas');
  canvas.width = PLANE_PX;
  canvas.height = PLANE_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const margin = 5;
  const scale = (PLANE_PX - margin * 2) / 24;
  ctx.translate(margin, margin);
  ctx.scale(scale, scale);
  const plane = new Path2D(
    'M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z',
  );
  ctx.strokeStyle = MAP_PALETTE[theme].airportOutline;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke(plane);
  ctx.fillStyle = MAP_PALETTE[theme].airport;
  ctx.fill(plane);
  const image = ctx.getImageData(0, 0, PLANE_PX, PLANE_PX);
  if (!map.hasImage(AIRPORT_ICON)) map.addImage(AIRPORT_ICON, image, { pixelRatio: 2 });
}

export function addAirportLayers(map: MapLibreMap, theme: Theme): void {
  registerPlaneIcon(map, theme);
  map.addSource(AIRPORTS_SOURCE, { type: 'geojson', data: EMPTY_COLLECTION });
  map.addLayer(
    {
      id: AIRPORT_ICONS_LAYER,
      type: 'symbol',
      source: AIRPORTS_SOURCE,
      layout: {
        'icon-image': AIRPORT_ICON,
        'icon-size': airportIconSize(false) as never,
        'icon-allow-overlap': ['step', ['zoom'], false, AIRPORT_DECLUTTER_MAX_ZOOM, true] as never,
        'icon-padding': 3,
        'symbol-sort-key': ['case', ['get', 'large'], 0, 1] as never,
      },
      paint: {
        'icon-opacity': 0.8,
      },
    },
    PLACE_CIRCLES_LAYER,
  );
  map.addLayer(
    {
      id: AIRPORT_LABELS_LAYER,
      type: 'symbol',
      source: AIRPORTS_SOURCE,
      minzoom: 6,
      filter: AIRPORT_LABEL_FILTER_QUIET as never,
      layout: {
        'text-field': ['get', 'iata'] as never,
        'text-font': ['Noto Sans Bold'],
        'text-size': 10,
        'text-offset': [0, 1.1],
        'text-anchor': 'top',
        'text-optional': true,
      },
      paint: {
        'text-color': MAP_PALETTE[theme].airportLabel,
        'text-halo-color': MAP_PALETTE[theme].airportHalo,
        'text-halo-width': 1.2,
      },
    },
    PLACE_CIRCLES_LAYER,
  );
}

export function updateAirports(map: MapLibreMap, airports: Airport[]): void {
  const source = map.getSource<GeoJSONSource>(AIRPORTS_SOURCE);
  if (!source) return;
  source.setData({
    type: 'FeatureCollection',
    features: airports.map((a) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [a.lon, a.lat] },
      properties: { key: a.key, iata: a.iata, large: a.large },
    })),
  });
}

export function updateAirportEmphasis(map: MapLibreMap, emphasized: boolean): void {
  if (map.getLayer(AIRPORT_ICONS_LAYER)) {
    map.setLayoutProperty(AIRPORT_ICONS_LAYER, 'icon-size', airportIconSize(emphasized) as never);
    map.setPaintProperty(AIRPORT_ICONS_LAYER, 'icon-opacity', emphasized ? 1 : 0.8);
  }
  if (map.getLayer(AIRPORT_LABELS_LAYER)) {
    map.setFilter(
      AIRPORT_LABELS_LAYER,
      (emphasized ? AIRPORT_LABEL_FILTER_EMPHASIZED : AIRPORT_LABEL_FILTER_QUIET) as never,
    );
    map.setLayerZoomRange(AIRPORT_LABELS_LAYER, emphasized ? 4 : 6, 24);
  }
}
