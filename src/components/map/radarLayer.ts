import type { Map as MapLibreMap, RasterTileSource } from 'maplibre-gl';
import { RADAR_TILE_MAX_ZOOM, RADAR_TILE_SIZE } from '../../core/radar/rainviewer';
import { overlayFadeMs, PLACE_CIRCLES_LAYER } from './mapLayers';
import { WIND_ARROW_LAYER } from './windArrowLayer';

const RADAR_SOURCE = 'rain-radar';
const RADAR_LAYER = 'rain-radar-raster';

const RADAR_OPACITY = 0.7;

const RADAR_ATTRIBUTION = '<a href="https://www.rainviewer.com/" target="_blank">RainViewer</a>';

let hideTimer: number | null = null;

export function cancelRadarFade(): void {
  if (hideTimer !== null) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function ensureRadarLayer(map: MapLibreMap, tileUrl: string): void {
  if (map.getSource(RADAR_SOURCE)) return;
  map.addSource(RADAR_SOURCE, {
    type: 'raster',
    tiles: [tileUrl],
    tileSize: RADAR_TILE_SIZE,
    maxzoom: RADAR_TILE_MAX_ZOOM,
    attribution: RADAR_ATTRIBUTION,
  });
  const before = map.getLayer(WIND_ARROW_LAYER)
    ? WIND_ARROW_LAYER
    : map.getLayer(PLACE_CIRCLES_LAYER)
      ? PLACE_CIRCLES_LAYER
      : undefined;
  map.addLayer(
    {
      id: RADAR_LAYER,
      type: 'raster',
      source: RADAR_SOURCE,
      paint: {
        'raster-opacity': 0,
        'raster-opacity-transition': { duration: overlayFadeMs() },
        'raster-resampling': 'linear',
      },
    },
    before,
  );
}

export function updateRadarLayer(map: MapLibreMap, tileUrl: string | null): void {
  if (tileUrl === null) {
    if (map.getLayer(RADAR_LAYER)) {
      const duration = overlayFadeMs();
      map.setPaintProperty(RADAR_LAYER, 'raster-opacity-transition', { duration });
      map.setPaintProperty(RADAR_LAYER, 'raster-opacity', 0);
      cancelRadarFade();
      hideTimer = window.setTimeout(() => {
        hideTimer = null;
        try {
          if (map.getLayer(RADAR_LAYER)) map.setLayoutProperty(RADAR_LAYER, 'visibility', 'none');
        } catch {}
      }, duration);
    }
    return;
  }
  ensureRadarLayer(map, tileUrl);
  const source = map.getSource(RADAR_SOURCE) as RasterTileSource | undefined;
  if (source && source.tiles?.[0] !== tileUrl) source.setTiles([tileUrl]);
  if (map.getLayer(RADAR_LAYER)) {
    cancelRadarFade();
    map.setLayoutProperty(RADAR_LAYER, 'visibility', 'visible');
    map.setPaintProperty(RADAR_LAYER, 'raster-opacity-transition', { duration: overlayFadeMs() });
    map.setPaintProperty(RADAR_LAYER, 'raster-opacity', RADAR_OPACITY);
  }
}
