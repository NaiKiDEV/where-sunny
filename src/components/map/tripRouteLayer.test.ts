import type { Feature, LineString } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { describe, expect, it } from 'vitest';
import { removeTripRoute, updateTripRoute } from './tripRouteLayer';

const BERLIN = { lat: 52.52, lon: 13.405 };
const HAMBURG = { lat: 53.5511, lon: 9.9937 };

/** Just enough of the MapLibre surface these two functions touch. */
function fakeMap() {
  const sources = new Map<string, { data: Feature }>();
  const layers: string[] = [];
  const map = {
    getSource: (id: string) => {
      const entry = sources.get(id);
      return entry ? { setData: (data: Feature) => (entry.data = data) } : undefined;
    },
    addSource: (id: string, spec: { data: Feature }) => sources.set(id, { data: spec.data }),
    addLayer: (spec: { id: string }) => layers.push(spec.id),
    getLayer: (id: string) => (layers.includes(id) ? { id } : undefined),
    removeLayer: (id: string) => layers.splice(layers.indexOf(id), 1),
    removeSource: (id: string) => sources.delete(id),
  };
  const drawn = () => {
    const feature = sources.get('trip-route')?.data;
    return feature ? (feature.geometry as LineString).coordinates : null;
  };
  return { map: map as unknown as MapLibreMap, drawn, layerCount: () => layers.length };
}

describe('updateTripRoute', () => {
  it('draws the routed road when OSRM gave us one', () => {
    const { map, drawn } = fakeMap();
    const road: [number, number][] = [
      [13.405, 52.52],
      [12.2, 52.9],
      [9.9937, 53.5511],
    ];
    updateTripRoute(map, [BERLIN, HAMBURG], road);
    expect(drawn()).toEqual(road);
  });

  // Routing is best-effort (demo server, 2,000 km cap, offline), so no geometry
  // has to mean the old straight line, never a blank map.
  it('falls back to the straight chain when there is no usable geometry', () => {
    const straight = [
      [13.405, 52.52],
      [9.9937, 53.5511],
    ];
    for (const geometry of [null, [] as [number, number][], [[13.405, 52.52]] as [number, number][]]) {
      const { map, drawn } = fakeMap();
      updateTripRoute(map, [BERLIN, HAMBURG], geometry);
      expect(drawn()).toEqual(straight);
    }
  });

  it('swaps a late-arriving road onto the line already drawn straight', () => {
    const { map, drawn, layerCount } = fakeMap();
    updateTripRoute(map, [BERLIN, HAMBURG], null);
    const road: [number, number][] = [
      [13.405, 52.52],
      [12.2, 52.9],
      [9.9937, 53.5511],
    ];
    updateTripRoute(map, [BERLIN, HAMBURG], road);
    expect(drawn()).toEqual(road);
    expect(layerCount()).toBe(2); // casing + line, added once
  });

  it('adds nothing for a chain too short to draw', () => {
    const { map, drawn, layerCount } = fakeMap();
    updateTripRoute(map, [BERLIN], null);
    expect(drawn()).toBeNull();
    expect(layerCount()).toBe(0);
  });

  it('clears the line when the chain goes away', () => {
    const { map, drawn } = fakeMap();
    updateTripRoute(map, [BERLIN, HAMBURG], null);
    updateTripRoute(map, null, null);
    expect(drawn()).toEqual([]);
  });
});

describe('removeTripRoute', () => {
  it('takes the layers and source back off the map', () => {
    const { map, drawn, layerCount } = fakeMap();
    updateTripRoute(map, [BERLIN, HAMBURG], null);
    removeTripRoute(map);
    expect(layerCount()).toBe(0);
    expect(drawn()).toBeNull();
  });
});
