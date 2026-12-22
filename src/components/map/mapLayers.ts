import type { GeoJSONSource, ImageSource, Map as MapLibreMap } from 'maplibre-gl';
import type { ScoredPlace } from '../../core/types';
import type { Theme } from '../../lib/appearance';
import { scoreStepExpression, scoreTextStepExpression } from '../../lib/scoreColor';
import type { OverlayMode, OverlayStyle } from '../../state/store';
import { addBannedLayers, addBannedSource } from './bannedLayer';
import { EMPTY_COLLECTION } from './emptyCollection';
import { MAP_PALETTE } from './mapPalette';
import { addRadiusLayer, addRadiusSource } from './radiusLayer';
import { prefersReducedMotion } from './reducedMotion';
import { computeFieldImage, releaseFieldUrl, type FieldPoint } from './weatherField';

export const PLACES_SOURCE = 'places';
export const PLACE_CIRCLES_LAYER = 'place-circles';
const PLACE_SCORES_TOP_LAYER = 'place-scores-top';
const PLACE_SCORES_REST_LAYER = 'place-scores-rest';
const SELECTED_PLACE_SOURCE = 'selected-place';
const PLACE_SCORE_SELECTED_LAYER = 'place-score-selected';
const WEATHER_HEATMAP_LAYER = 'weather-heatmap';
const WEATHER_FIELD_SOURCE = 'weather-field';
const WEATHER_FIELD_LAYER = 'weather-field-raster';

function transparentPng(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  return canvas.toDataURL();
}
const PLACEHOLDER_COORDS: [[number, number], [number, number], [number, number], [number, number]] = [
  [-1, 1],
  [1, 1],
  [1, -1],
  [-1, -1],
];

const SUN_RAMP: unknown[] = [
  'interpolate',
  ['linear'],
  ['heatmap-density'],
  0, 'rgba(255, 214, 109, 0)',
  0.15, 'rgba(255, 207, 110, 0.35)',
  0.5, 'rgba(242, 179, 61, 0.62)',
  1, 'rgba(231, 149, 20, 0.85)',
];
const RAIN_RAMP: unknown[] = [
  'interpolate',
  ['linear'],
  ['heatmap-density'],
  0, 'rgba(74, 134, 197, 0)',
  0.15, 'rgba(90, 139, 191, 0.32)',
  0.5, 'rgba(74, 134, 197, 0.58)',
  1, 'rgba(40, 90, 150, 0.82)',
];

const weightExpression = (prop: 'sun' | 'wet'): unknown[] => [
  'interpolate',
  ['linear'],
  ['get', prop],
  0, 0,
  100, 1,
];

const TOP_RANKS = 12;
const REST_LABEL_MIN_ZOOM = 7;

const isSelected = (): unknown[] => ['boolean', ['feature-state', 'selected'], false];

const topTierTerms = (): unknown[][] => [
  ['<=', ['get', 'rank'], TOP_RANKS],
  ['==', ['get', 'kind'], 'pin'],
];

const isTopTier: unknown[] = ['any', ...topTierTerms()];

const isTopTierOrSelected = (): unknown[] => ['any', ...topTierTerms(), isSelected()];

function radiusExpression(restRadius: number): unknown[] {
  return [
    'case',
    isSelected(),
    16,
    ['==', ['get', 'kind'], 'pin'],
    12,
    ['<=', ['get', 'rank'], TOP_RANKS],
    ['interpolate', ['linear'], ['get', 'score'], 0, 9, 100, 13],
    restRadius,
  ];
}

function addPlaceSources(map: MapLibreMap): void {
  map.addSource(PLACES_SOURCE, { type: 'geojson', data: EMPTY_COLLECTION, promoteId: 'key' });
  map.addSource(SELECTED_PLACE_SOURCE, { type: 'geojson', data: EMPTY_COLLECTION });
}

function addWeatherHeatmapLayer(map: MapLibreMap): void {
  map.addLayer({
    id: WEATHER_HEATMAP_LAYER,
    type: 'heatmap',
    source: PLACES_SOURCE,
    layout: { visibility: 'none' },
    paint: {
      'heatmap-weight': weightExpression('sun') as never,
      'heatmap-color': SUN_RAMP as never,
      'heatmap-radius': [
        'interpolate',
        ['linear'],
        ['zoom'],
        4, 20,
        7, 38,
        11, 64,
      ] as never,
      'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 4, 1, 11, 1.6] as never,
      'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.6, 11, 0.42] as never,
    },
  });
}

function addWeatherFieldLayer(map: MapLibreMap): void {
  map.addSource(WEATHER_FIELD_SOURCE, {
    type: 'image',
    url: transparentPng(),
    coordinates: PLACEHOLDER_COORDS,
  });
  map.addLayer({
    id: WEATHER_FIELD_LAYER,
    type: 'raster',
    source: WEATHER_FIELD_SOURCE,
    layout: { visibility: 'none' },
    paint: {
      'raster-opacity': 0.92,
      'raster-resampling': 'linear',
      'raster-fade-duration': 0,
    },
  });
}

const PLACE_OPACITY: unknown[] = ['case', isTopTierOrSelected(), 0.95, 0.75];
const FADED_PLACE_OPACITY: unknown[] = ['case', isSelected(), 0.95, 0.3];

function addPlaceCircleLayer(map: MapLibreMap, theme: Theme): void {
  const { pinStroke, placeStroke } = MAP_PALETTE[theme];
  map.addLayer({
    id: PLACE_CIRCLES_LAYER,
    type: 'circle',
    source: PLACES_SOURCE,
    paint: {
      'circle-color': scoreStepExpression('score') as never,
      'circle-radius': [
        'interpolate',
        ['linear'],
        ['zoom'],
        5,
        radiusExpression(4.5),
        9,
        radiusExpression(9),
      ] as never,
      'circle-stroke-color': ['case', ['==', ['get', 'kind'], 'pin'], pinStroke, placeStroke] as never,
      'circle-stroke-width': [
        'case',
        isSelected(),
        3,
        ['==', ['get', 'kind'], 'pin'],
        2.5,
        1.5,
      ] as never,
      'circle-opacity': PLACE_OPACITY as never,
    },
  });
}

function addPlaceScoreLayers(map: MapLibreMap): void {
  const symbolLayout = {
    'text-field': ['to-string', ['get', 'score']] as never,
    'text-font': ['Noto Sans Bold'],
    'text-allow-overlap': true,
    'symbol-sort-key': ['-', 100, ['get', 'score']] as never,
  };
  const symbolPaint = { 'text-color': scoreTextStepExpression('score') as never };
  const hideWhenSelected = { 'text-opacity': ['case', isSelected(), 0, 1] as never };

  map.addLayer({
    id: PLACE_SCORES_TOP_LAYER,
    type: 'symbol',
    source: PLACES_SOURCE,
    filter: isTopTier as never,
    layout: { ...symbolLayout, 'text-size': 11 },
    paint: { ...symbolPaint, ...hideWhenSelected },
  });

  map.addLayer({
    id: PLACE_SCORES_REST_LAYER,
    type: 'symbol',
    source: PLACES_SOURCE,
    filter: ['!', isTopTier] as never,
    minzoom: REST_LABEL_MIN_ZOOM,
    layout: { ...symbolLayout, 'text-size': 10 },
    paint: { ...symbolPaint, ...hideWhenSelected },
  });

  map.addLayer({
    id: PLACE_SCORE_SELECTED_LAYER,
    type: 'symbol',
    source: SELECTED_PLACE_SOURCE,
    layout: {
      ...symbolLayout,
      'text-size': 13,
      'text-ignore-placement': true,
    },
    paint: symbolPaint,
  });
}

export function addMapLayers(map: MapLibreMap, theme: Theme): void {
  addRadiusSource(map);
  addPlaceSources(map);
  addBannedSource(map);
  addWeatherHeatmapLayer(map);
  addWeatherFieldLayer(map);
  addRadiusLayer(map, theme);
  addBannedLayers(map);
  addPlaceCircleLayer(map, theme);
  addPlaceScoreLayers(map);
}

function wetness(scored: ScoredPlace): number {
  const cloud = scored.best.cloudCoverMean;
  const rain = scored.best.precipProbMax;
  return Math.round(Math.min(100, Math.max(0, 0.45 * cloud + 0.55 * rain)));
}

function setLayerVisible(map: MapLibreMap, id: string, visible: boolean): void {
  if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
}

export function setPlacesFaded(map: MapLibreMap, faded: boolean): void {
  if (!map.getLayer(PLACE_CIRCLES_LAYER)) return;
  map.setPaintProperty(PLACE_CIRCLES_LAYER, 'circle-opacity', (faded ? FADED_PLACE_OPACITY : PLACE_OPACITY) as never);
  map.setPaintProperty(PLACE_CIRCLES_LAYER, 'circle-stroke-opacity', (faded ? FADED_PLACE_OPACITY : 1) as never);
  setLayerVisible(map, PLACE_SCORES_TOP_LAYER, !faded);
  setLayerVisible(map, PLACE_SCORES_REST_LAYER, !faded);
}

export function overlayFadeMs(): number {
  return prefersReducedMotion() ? 0 : 320;
}

let fieldToken = 0;

let appliedFieldUrl: string | null = null;

export function updateOverlay(
  map: MapLibreMap,
  results: ScoredPlace[],
  pinned: ScoredPlace[],
  mode: OverlayMode,
  style: OverlayStyle,
): void {
  if (!map.getLayer(WEATHER_HEATMAP_LAYER)) return;
  const glowOn = mode !== 'off' && style === 'glow';
  const fieldOn = mode !== 'off' && style === 'field';

  setLayerVisible(map, WEATHER_HEATMAP_LAYER, glowOn);
  if (glowOn) {
    map.setPaintProperty(WEATHER_HEATMAP_LAYER, 'heatmap-weight', weightExpression(mode === 'sun' ? 'sun' : 'wet') as never);
    map.setPaintProperty(WEATHER_HEATMAP_LAYER, 'heatmap-color', (mode === 'sun' ? SUN_RAMP : RAIN_RAMP) as never);
  }

  const token = ++fieldToken;
  const source = map.getSource(WEATHER_FIELD_SOURCE) as ImageSource | undefined;
  if (!fieldOn || !source) {
    setLayerVisible(map, WEATHER_FIELD_LAYER, false);
    return;
  }
  const points: FieldPoint[] = [...results, ...pinned].map((s) => ({
    lon: s.place.lon,
    lat: s.place.lat,
    sun: s.score,
    wet: wetness(s),
  }));
  void computeFieldImage(points, mode)
    .then((image) => {
      if (token !== fieldToken) {
        releaseFieldUrl(image?.url ?? null);
        return;
      }
      try {
        if (!image) {
          setLayerVisible(map, WEATHER_FIELD_LAYER, false);
          return;
        }
        source.updateImage({ url: image.url, coordinates: image.coordinates });
        releaseFieldUrl(appliedFieldUrl);
        appliedFieldUrl = image.url;
        setLayerVisible(map, WEATHER_FIELD_LAYER, true);
      } catch {
        if (image && image.url !== appliedFieldUrl) releaseFieldUrl(image.url);
      }
    })
    .catch(() => {});
}

function placeFeature(scored: ScoredPlace, rank: number) {
  return {
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [scored.place.lon, scored.place.lat] },
    properties: {
      key: scored.place.key,
      kind: scored.place.kind,
      score: scored.score,
      sun: scored.score,
      wet: wetness(scored),
      rank,
      name: scored.place.name,
    },
  };
}

export function updatePlaces(map: MapLibreMap, results: ScoredPlace[], pinned: ScoredPlace[]): void {
  const source = map.getSource<GeoJSONSource>(PLACES_SOURCE);
  if (!source) return;

  const features = [...results]
    .map((scored, i) => ({ scored, rank: i + 1 }))
    .sort((a, b) => a.scored.score - b.scored.score)
    .map(({ scored, rank }) => placeFeature(scored, rank));
  for (const pin of pinned) features.push(placeFeature(pin, 0));

  source.setData({ type: 'FeatureCollection', features });
}

export function updateSelectedPlace(map: MapLibreMap, selected: ScoredPlace | null): void {
  if (!map.getSource(PLACES_SOURCE)) return;
  map.removeFeatureState({ source: PLACES_SOURCE });
  if (selected) map.setFeatureState({ source: PLACES_SOURCE, id: selected.place.key }, { selected: true });

  const labels = map.getSource<GeoJSONSource>(SELECTED_PLACE_SOURCE);
  if (!labels) return;
  labels.setData(
    selected
      ? { type: 'FeatureCollection', features: [placeFeature(selected, 0)] }
      : EMPTY_COLLECTION,
  );
}
