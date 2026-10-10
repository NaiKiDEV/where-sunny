import { useEffect, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  fetchSteeringWind,
  gridPoints,
  MIN_ARROW_ZOOM,
  type GridBounds,
} from '../../core/wind/steering';
import { updateWindArrows } from './windArrowLayer';

const ARROW_MOVE_DEBOUNCE_MS = 400;

const MAX_ARROW_ZOOM = 10;

interface WindArrowsOptions {
  mapRef: RefObject<MapLibreMap | null>;
  isMapReady: boolean;
  windArrows: boolean;
  inTripActive: boolean;
}

export function useWindArrows({ mapRef, isMapReady, windArrows, inTripActive }: WindArrowsOptions): void {
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) return;
    if (!windArrows || inTripActive) {
      updateWindArrows(map, null);
      return;
    }
    let cancelled = false;
    let requestToken = 0;
    let debounceTimer: number | null = null;

    const refresh = () => {
      const m = mapRef.current;
      if (!m) return;
      const zoom = m.getZoom();
      if (zoom < MIN_ARROW_ZOOM || zoom > MAX_ARROW_ZOOM) {
        updateWindArrows(m, null);
        return;
      }
      const b = m.getBounds();
      const bounds: GridBounds = {
        west: b.getWest(),
        south: b.getSouth(),
        east: b.getEast(),
        north: b.getNorth(),
      };
      const token = ++requestToken;
      fetchSteeringWind(gridPoints(bounds))
        .then((arrows) => {
          if (!cancelled && token === requestToken && mapRef.current) {
            updateWindArrows(mapRef.current, arrows);
          }
        })
        .catch(() => {});
    };

    const onMoveEnd = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(refresh, ARROW_MOVE_DEBOUNCE_MS);
    };

    refresh();
    map.on('moveend', onMoveEnd);
    return () => {
      cancelled = true;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      map.off('moveend', onMoveEnd);
      if (mapRef.current) updateWindArrows(mapRef.current, null);
    };
  }, [isMapReady, windArrows, inTripActive]);
}
