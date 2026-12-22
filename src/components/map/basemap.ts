import type { FilterSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import type { Theme } from '../../lib/appearance';

const STYLE_URLS: Record<Theme, string> = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

export interface Basemap {
  theme: Theme;
}

export interface LoadedBasemap extends Basemap {
  style: StyleSpecification;
}

const LAND = '#1c2129';
const HALO = '#10141ae6';

const DARK = {
  land: LAND,
  ice: '#2b323d',
  residential: '#232933',
  green: '#1f2a25',
  water: '#16293d',
  waterLabel: '#7fa6cf',
  building: '#262d37',
  buildingEdge: '#313a46',
  aeroway: '#2f3743',
  roadCasing: '#171b22',
  roadMinor: '#2d3541',
  roadMajor: '#3b4553',
  roadMotorway: '#4f5a6a',
  rail: '#38414e',
  roadLabel: '#9c9486',
  borderCountry: '#5d6776',
  borderState: '#3f4856',
  labelCountry: '#c9bca4',
  labelCity: '#e6dfd2',
  labelTown: '#b5aa97',
  labelMinor: '#978d7d',
} as const;

const byZoom = (...stops: number[]): unknown[] => ['interpolate', ['linear'], ['zoom'], ...stops];

const PLACE_LABELS: Record<string, { color: string; size?: unknown[] }> = {
  place_city_large: { color: DARK.labelCity, size: byZoom(4, 12, 10, 18) },
  place_city: { color: DARK.labelCity, size: byZoom(5, 11, 11, 16) },
  place_town: { color: DARK.labelTown, size: byZoom(8, 11, 13, 15) },
  place_village: { color: DARK.labelTown, size: byZoom(10, 10, 14, 13) },
  place_state: { color: DARK.labelMinor },
  place_country_major: { color: DARK.labelCountry },
  place_country_minor: { color: DARK.labelCountry },
  place_country_other: { color: DARK.labelCountry },
};

function roadColor(id: string): string {
  if (id.includes('dashline') || id.includes('pier')) return DARK.land;
  if (id.startsWith('railway')) return DARK.rail;
  if (id.includes('casing')) return DARK.roadCasing;
  if (id.includes('motorway')) return DARK.roadMotorway;
  if (id.includes('major')) return DARK.roadMajor;
  return DARK.roadMinor;
}

function fillColor(id: string, sourceLayer: string): string | null {
  switch (sourceLayer) {
    case 'water':
      return DARK.water;
    case 'landcover':
      return id.includes('wood') ? DARK.green : DARK.ice;
    case 'landuse':
      return id.includes('park') ? DARK.green : DARK.residential;
    case 'building':
      return DARK.building;
    case 'aeroway':
      return DARK.residential;
    case 'transportation':
      return DARK.land;
    default:
      return null;
  }
}

function lineColor(id: string, sourceLayer: string): string | null {
  switch (sourceLayer) {
    case 'waterway':
      return DARK.water;
    case 'boundary':
      return id.includes('country') ? DARK.borderCountry : DARK.borderState;
    case 'aeroway':
      return DARK.aeroway;
    case 'transportation':
      return roadColor(id);
    default:
      return null;
  }
}

function labelStyle(id: string, sourceLayer: string): { color: string; size?: unknown[] } | null {
  switch (sourceLayer) {
    case 'water_name':
      return { color: DARK.waterLabel };
    case 'transportation_name':
      return { color: DARK.roadLabel };
    case 'place':
      return PLACE_LABELS[id] ?? { color: DARK.labelMinor };
    default:
      return null;
  }
}

const SETTLEMENTS = /^place_(city|town|village|suburb|other)/;

const ABOVE_DOT = {
  'text-transform': 'none',
  'text-anchor': 'bottom',
  'text-offset': [0, -0.45],
  'text-justify': 'center',
} as const;

function labelLayout(id: string, size: unknown[] | undefined): Record<string, unknown> {
  return {
    ...(size ? { 'text-size': size } : {}),
    ...(SETTLEMENTS.test(id) ? ABOVE_DOT : {}),
  };
}

function onLandOnly(filter: FilterSpecification | undefined): FilterSpecification {
  const landOnly = ['!=', ['get', 'maritime'], 1];
  return (filter ? ['all', filter, landOnly] : landOnly) as FilterSpecification;
}

function recolorLayer(layer: LayerSpecification): LayerSpecification {
  if (layer.type === 'background') {
    return { ...layer, paint: { ...layer.paint, 'background-color': DARK.land } };
  }
  const sourceLayer = 'source-layer' in layer ? (layer['source-layer'] ?? '') : '';
  if (layer.type === 'fill') {
    const color = fillColor(layer.id, sourceLayer);
    if (!color) return layer;
    const { 'fill-pattern': _patternMissingFromSprite, ...rest } = layer.paint ?? {};
    const paint: typeof layer.paint = { ...rest, 'fill-color': color };
    if (sourceLayer === 'building') paint['fill-outline-color'] = DARK.buildingEdge;
    return { ...layer, paint };
  }
  if (layer.type === 'line') {
    const color = lineColor(layer.id, sourceLayer);
    if (!color) return layer;
    const paint = { ...layer.paint, 'line-color': color };
    return sourceLayer === 'boundary'
      ? { ...layer, filter: onLandOnly(layer.filter), paint }
      : { ...layer, paint };
  }
  if (layer.type === 'symbol') {
    const label = labelStyle(layer.id, sourceLayer);
    if (!label) return layer;
    const { 'icon-image': _missingFromSprite, ...layout } = layer.layout ?? {};
    return {
      ...layer,
      ...(layer.id === 'highway_name_motorway' ? { minzoom: 8 } : {}),
      layout: { ...layout, ...labelLayout(layer.id, label.size) },
      paint: {
        ...layer.paint,
        'text-color': label.color,
        'text-halo-color': HALO,
        'text-halo-width': 1.2,
      },
    };
  }
  return layer;
}

export function toNightStyle(style: StyleSpecification): StyleSpecification {
  return { ...style, layers: style.layers.map(recolorLayer) };
}

async function fetchStyle(theme: Theme): Promise<LoadedBasemap> {
  const res = await fetch(STYLE_URLS[theme]);
  if (!res.ok) throw new Error(`map style ${theme}: HTTP ${res.status}`);
  const style = (await res.json()) as StyleSpecification;
  return { theme, style: theme === 'dark' ? toNightStyle(style) : style };
}

export async function loadBasemap(theme: Theme, fallback: Theme | null): Promise<LoadedBasemap> {
  try {
    return await fetchStyle(theme);
  } catch (error) {
    if (fallback === null || fallback === theme) throw error;
    return fetchStyle(fallback);
  }
}
