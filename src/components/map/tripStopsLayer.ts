import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { Theme } from '../../lib/appearance';
import { scoreColor, scoreTextColor } from '../../lib/scoreColor';
import { MAP_PALETTE } from './mapPalette';

const TRIP_STOPS_SOURCE = 'trip-stops';
export const TRIP_STOPS_LAYER = 'trip-stops-circle';
const TRIP_STOP_NUMBERS_LAYER = 'trip-stops-number';
const TRIP_STOP_NAMES_LAYER = 'trip-stops-name';

export interface TripStopPoint {
  key: string;
  name: string;
  lat: number;
  lon: number;
  score: number | null;
}

export function tripStopFeatures(stops: TripStopPoint[], unscored: string, unscoredText: string): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: stops.map((stop, i) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [stop.lon, stop.lat] },
      properties: {
        key: stop.key,
        name: stop.name,
        number: String(i + 1),
        order: i,
        color: stop.score === null ? unscored : scoreColor(stop.score),
        text: stop.score === null ? unscoredText : scoreTextColor(stop.score),
      },
    })),
  };
}

export function updateTripStops(map: MapLibreMap, stops: TripStopPoint[], theme: Theme): void {
  const palette = MAP_PALETTE[theme];
  const data = tripStopFeatures(stops, palette.unscored, palette.unscoredText);
  const source = map.getSource<GeoJSONSource>(TRIP_STOPS_SOURCE);
  if (source) {
    source.setData(data);
    return;
  }
  if (stops.length === 0) return;

  map.addSource(TRIP_STOPS_SOURCE, { type: 'geojson', data });
  map.addLayer({
    id: TRIP_STOPS_LAYER,
    type: 'circle',
    source: TRIP_STOPS_SOURCE,
    layout: { 'circle-sort-key': ['-', 0, ['get', 'order']] as never },
    paint: {
      'circle-color': ['get', 'color'] as never,
      'circle-radius': 13,
      'circle-stroke-color': palette.stopStroke,
      'circle-stroke-width': 2.5,
    },
  });
  map.addLayer({
    id: TRIP_STOP_NAMES_LAYER,
    type: 'symbol',
    source: TRIP_STOPS_SOURCE,
    layout: {
      'text-field': ['get', 'name'] as never,
      'text-font': ['Noto Sans Bold'],
      'text-size': 12,
      'text-anchor': 'top',
      'text-offset': [0, 1.65],
      'text-max-width': 9,
      'text-optional': true,
    },
    paint: {
      'text-color': palette.stopName,
      'text-halo-color': palette.stopNameHalo,
      'text-halo-width': 1.6,
    },
  });
  map.addLayer({
    id: TRIP_STOP_NUMBERS_LAYER,
    type: 'symbol',
    source: TRIP_STOPS_SOURCE,
    layout: {
      'text-field': ['get', 'number'] as never,
      'text-font': ['Noto Sans Bold'],
      'text-size': 12,
      'symbol-sort-key': ['get', 'order'] as never,
      'text-allow-overlap': true,
      'text-padding': 10,
    },
    paint: { 'text-color': ['get', 'text'] as never },
  });
}
