import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { EMPTY_COLLECTION } from './emptyCollection';

const BANNED_SOURCE = 'banned-countries';
const BANNED_FILL_LAYER = 'banned-countries-fill';
const BANNED_HATCH_LAYER = 'banned-countries-hatch';
const BANNED_OUTLINE_LAYER = 'banned-countries-outline';
const BAN_HATCH_IMAGE = 'ban-hatch';

const BANNED_RED = '#d1332e';
const BAN_HATCH_SIZE = 16;

let allCountriesPromise: Promise<FeatureCollection> | null = null;

export function loadAllCountries(): Promise<FeatureCollection> {
  if (!allCountriesPromise) {
    allCountriesPromise = fetch(`${import.meta.env.BASE_URL}data/countries.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`countries.json: HTTP ${res.status}`);
        return res.json() as Promise<FeatureCollection>;
      })
      .catch(() => EMPTY_COLLECTION);
  }
  return allCountriesPromise;
}

export function bannedSubset(all: FeatureCollection, codes: ReadonlySet<string>): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: all.features.filter((f) => {
      const code = f.properties?.code;
      return typeof code === 'string' && codes.has(code.toUpperCase());
    }),
  };
}

function registerBanHatch(map: MapLibreMap): void {
  if (map.hasImage(BAN_HATCH_IMAGE)) return;
  const canvas = document.createElement('canvas');
  canvas.width = BAN_HATCH_SIZE;
  canvas.height = BAN_HATCH_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.strokeStyle = 'rgba(209, 51, 46, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(BAN_HATCH_SIZE, BAN_HATCH_SIZE);
  ctx.moveTo(BAN_HATCH_SIZE, 0);
  ctx.lineTo(0, BAN_HATCH_SIZE);
  ctx.stroke();
  const imageData = ctx.getImageData(0, 0, BAN_HATCH_SIZE, BAN_HATCH_SIZE);
  if (!map.hasImage(BAN_HATCH_IMAGE)) map.addImage(BAN_HATCH_IMAGE, imageData, { pixelRatio: 2 });
}

export function addBannedSource(map: MapLibreMap): void {
  map.addSource(BANNED_SOURCE, { type: 'geojson', data: EMPTY_COLLECTION });
}

export function addBannedLayers(map: MapLibreMap): void {
  registerBanHatch(map);
  map.addLayer({
    id: BANNED_FILL_LAYER,
    type: 'fill',
    source: BANNED_SOURCE,
    paint: {
      'fill-color': BANNED_RED,
      'fill-opacity': 0.18,
    },
  });
  map.addLayer({
    id: BANNED_HATCH_LAYER,
    type: 'fill',
    source: BANNED_SOURCE,
    paint: {
      'fill-pattern': BAN_HATCH_IMAGE,
    },
  });
  map.addLayer({
    id: BANNED_OUTLINE_LAYER,
    type: 'line',
    source: BANNED_SOURCE,
    paint: {
      'line-color': BANNED_RED,
      'line-width': 1.5,
      'line-opacity': 0.9,
    },
  });
}

export function updateBannedCountries(map: MapLibreMap, data: FeatureCollection): void {
  const source = map.getSource<GeoJSONSource>(BANNED_SOURCE);
  if (!source) return;
  source.setData(data);
}
