import type { LngLat, Map as MapLibreMap, MapGeoJSONFeature, Point, PointLike } from 'maplibre-gl';
import { buildPointPlace, type PointLabel } from '../../core/map/pointPlace';
import { useAppStore } from '../../state/store';
import { PLACE_CIRCLES_LAYER } from './mapLayers';
import { TRIP_STOPS_LAYER } from './tripStopsLayer';

const SETTLEMENT_LABEL_LAYERS = [
  'label_city_capital',
  'label_city',
  'label_town',
  'label_village',
  'label_other',
  'place_city_large',
  'place_city',
  'place_town',
  'place_village',
  'place_suburb',
  'place_other',
];

const LABEL_HIT_RADIUS = 34;

const LABEL_NAME_KEYS = ['name', 'name:latin', 'name:en'];

interface NearbyLabel {
  lat: number;
  lon: number;
  info: PointLabel;
}

export function safeQueryRenderedFeatures(
  map: MapLibreMap,
  geometry: PointLike | [PointLike, PointLike],
  layers: string[],
): MapGeoJSONFeature[] {
  try {
    return map.queryRenderedFeatures(geometry, { layers });
  } catch {
    return [];
  }
}

function hasLayer(map: MapLibreMap, id: string): boolean {
  try {
    return map.getLayer(id) !== undefined;
  } catch {
    return false;
  }
}

function labelName(props: Record<string, unknown>): string | null {
  for (const key of LABEL_NAME_KEYS) {
    const value = props[key];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
}

function nearbyPlaceLabel(map: MapLibreMap, point: Point): NearbyLabel | null {
  const present = SETTLEMENT_LABEL_LAYERS.filter((id) => map.getLayer(id));
  if (present.length === 0) return null;
  const box: [PointLike, PointLike] = [
    [point.x - LABEL_HIT_RADIUS, point.y - LABEL_HIT_RADIUS],
    [point.x + LABEL_HIT_RADIUS, point.y + LABEL_HIT_RADIUS],
  ];
  let best: NearbyLabel | null = null;
  let bestDist = Infinity;
  for (const hit of safeQueryRenderedFeatures(map, box, present)) {
    if (hit.geometry.type !== 'Point') continue;
    const props = (hit.properties ?? {}) as Record<string, unknown>;
    const name = labelName(props);
    if (!name) continue;
    const [lon, lat] = hit.geometry.coordinates as [number, number];
    const p = map.project([lon, lat]);
    const dist = (p.x - point.x) ** 2 + (p.y - point.y) ** 2;
    if (dist >= bestDist) continue;
    bestDist = dist;
    const info: PointLabel = { name };
    const country = props['country'];
    if (typeof country === 'string' && country.trim() !== '') info.country = country;
    const code = props['iso_a2'] ?? props['country_code'];
    if (typeof code === 'string' && code.trim() !== '') info.countryCode = code;
    best = { lat, lon, info };
  }
  return best;
}

function selectTripStopAt(map: MapLibreMap, point: PointLike): boolean {
  if (!map.getLayer(TRIP_STOPS_LAYER)) return false;
  const key = safeQueryRenderedFeatures(map, point, [TRIP_STOPS_LAYER])[0]?.properties?.key;
  const { trips, activeTripId, suggestOpen, suggestPreview, setPreviewPlace } =
    useAppStore.getState();
  const shownTrip =
    (suggestOpen ? suggestPreview : null) ?? trips.find((t) => t.id === activeTripId);
  const stop = shownTrip?.stops.find((s) => s.placeKey === key);
  if (!stop) return false;
  setPreviewPlace(stop.place);
  return true;
}

export function selectPlaceAt(map: MapLibreMap, point: PointLike): boolean {
  if (selectTripStopAt(map, point)) return true;
  const placeHits = safeQueryRenderedFeatures(map, point, [PLACE_CIRCLES_LAYER]);
  if (placeHits.length === 0) return false;
  useAppStore.getState().selectPlace((placeHits[0].properties?.key as string) ?? null);
  return true;
}

export function openMapPoint(map: MapLibreMap, point: Point, lngLat: LngLat): void {
  if (!hasLayer(map, PLACE_CIRCLES_LAYER)) return;
  if (selectPlaceAt(map, point)) return;
  const label = nearbyPlaceLabel(map, point);
  const lat = label ? label.lat : lngLat.lat;
  const lon = label ? label.lon : lngLat.lng;
  useAppStore.getState().setPreviewPlace(buildPointPlace(lat, lon, label?.info));
}
