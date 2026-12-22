import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { WindArrow } from '../../core/wind/steering';
import type { Theme } from '../../lib/appearance';
import { overlayFadeMs, PLACE_CIRCLES_LAYER } from './mapLayers';
import { MAP_PALETTE } from './mapPalette';

const ARROW_SOURCE = 'wind-arrows';
export const WIND_ARROW_LAYER = 'wind-arrows-symbol';
const ARROW_LAYER = WIND_ARROW_LAYER;
const ARROW_ICON = 'wind-arrow';
const ARROW_PX = 40;
const ARROW_OPACITY = 0.9;

const ARROW_PATH = 'M12 2 L19 11 L14 11 L14 22 L10 22 L10 11 L5 11 Z';

const speedFactor = (): unknown[] => ['interpolate', ['linear'], ['get', 'speed'], 0, 0.78, 60, 1.25];

const ARROW_SIZE: unknown[] = [
  'interpolate',
  ['linear'],
  ['zoom'],
  6, ['*', 0.5, speedFactor()],
  10, ['*', 0.85, speedFactor()],
];

function registerArrowIcon(map: MapLibreMap, theme: Theme): void {
  if (map.hasImage(ARROW_ICON)) return;
  const canvas = document.createElement('canvas');
  canvas.width = ARROW_PX;
  canvas.height = ARROW_PX;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const margin = 5;
  const scale = (ARROW_PX - margin * 2) / 24;
  ctx.translate(margin, margin);
  ctx.scale(scale, scale);
  const arrow = new Path2D(ARROW_PATH);
  ctx.strokeStyle = MAP_PALETTE[theme].arrowOutline;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke(arrow);
  ctx.fillStyle = MAP_PALETTE[theme].arrow;
  ctx.fill(arrow);
  const image = ctx.getImageData(0, 0, ARROW_PX, ARROW_PX);
  if (!map.hasImage(ARROW_ICON)) map.addImage(ARROW_ICON, image, { pixelRatio: 2 });
}

function ensureArrowLayer(map: MapLibreMap, theme: Theme): void {
  if (map.getSource(ARROW_SOURCE)) return;
  registerArrowIcon(map, theme);
  map.addSource(ARROW_SOURCE, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  });
  map.addLayer(
    {
      id: ARROW_LAYER,
      type: 'symbol',
      source: ARROW_SOURCE,
      layout: {
        'icon-image': ARROW_ICON,
        'icon-size': ARROW_SIZE as never,
        'icon-rotate': ['get', 'bearing'] as never,
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: {
        'icon-opacity': 0,
        'icon-opacity-transition': { duration: overlayFadeMs() },
      },
    },
    map.getLayer(PLACE_CIRCLES_LAYER) ? PLACE_CIRCLES_LAYER : undefined,
  );
}

export function updateWindArrows(
  map: MapLibreMap,
  arrows: WindArrow[] | null,
  theme: Theme,
): void {
  if (arrows === null) {
    if (map.getLayer(ARROW_LAYER)) {
      map.setPaintProperty(ARROW_LAYER, 'icon-opacity-transition', { duration: overlayFadeMs() });
      map.setPaintProperty(ARROW_LAYER, 'icon-opacity', 0);
    }
    return;
  }
  ensureArrowLayer(map, theme);
  const source = map.getSource<GeoJSONSource>(ARROW_SOURCE);
  if (!source) return;
  source.setData({
    type: 'FeatureCollection',
    features: arrows.map((a) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [a.lon, a.lat] },
      properties: { bearing: a.bearing, speed: a.speedKmh },
    })),
  });
  if (map.getLayer(ARROW_LAYER) && map.getLayer(PLACE_CIRCLES_LAYER)) {
    map.moveLayer(ARROW_LAYER, PLACE_CIRCLES_LAYER);
  }
  if (map.getLayer(ARROW_LAYER)) {
    map.setPaintProperty(ARROW_LAYER, 'icon-opacity-transition', { duration: overlayFadeMs() });
    map.setPaintProperty(ARROW_LAYER, 'icon-opacity', ARROW_OPACITY);
  }
}
