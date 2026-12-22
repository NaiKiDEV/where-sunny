import { useEffect, useRef, type RefObject } from 'react';
import type maplibregl from 'maplibre-gl';
import { haversineKm } from '../../core/geo';
import type { LatLon } from '../../core/types';
import type { Basemap } from './basemap';
import { setPlacesFaded } from './mapLayers';
import { setRadiusVisible, type FitPadding } from './radiusLayer';
import { prefersReducedMotion } from './reducedMotion';
import { fitTrip } from './tripFit';
import { updateTripStops, type TripStopPoint } from './tripStopsLayer';
import type { CameraSnapshot } from './useTripCamera';

const FIT_MS = 700;
const ORIGIN_OVERLAP_KM = 3;

interface TripPreviewOptions {
  mapRef: RefObject<maplibregl.Map | null>;
  userMarkerRef: RefObject<maplibregl.Marker | null>;
  cameraSnapshotRef: RefObject<CameraSnapshot | null>;
  basemap: Basemap | null;
  isMapReady: boolean;
  stops: TripStopPoint[];
  chain: LatLon[];
  origin: LatLon | null;
  inTripActive: boolean;
  isDetailOpen: boolean;
  padding: FitPadding;
}

export function useTripPreview({
  mapRef,
  userMarkerRef,
  cameraSnapshotRef,
  basemap,
  isMapReady,
  stops,
  chain,
  origin,
  inTripActive,
  isDetailOpen,
  padding,
}: TripPreviewOptions): void {
  const exploreCameraRef = useRef<CameraSnapshot | null>(null);
  const isPreviewing = stops.length > 0;
  const stopsKey = JSON.stringify(stops);
  const boundsKey = chain
    .map((c) => `${c.lat.toFixed(3)},${c.lon.toFixed(3)}`)
    .sort()
    .join(';');
  const originCovered =
    origin !== null && stops.some((stop) => haversineKm(stop, origin) < ORIGIN_OVERLAP_KM);

  useEffect(() => {
    const map = mapRef.current;
    if (!basemap || !map) return;
    updateTripStops(map, stops, basemap.theme);
    setPlacesFaded(map, isPreviewing);
    setRadiusVisible(map, !isPreviewing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemap, stopsKey]);

  useEffect(() => {
    if (inTripActive) return;
    const marker = userMarkerRef.current?.getElement();
    if (marker) marker.style.display = originCovered ? 'none' : '';
  }, [isMapReady, inTripActive, originCovered]);

  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) return;
    const duration = prefersReducedMotion() ? 0 : FIT_MS;

    if (!isPreviewing) {
      const before = exploreCameraRef.current;
      exploreCameraRef.current = null;
      if (!before) return;
      if (inTripActive) cameraSnapshotRef.current = before;
      else map.easeTo({ ...before, duration });
      return;
    }

    exploreCameraRef.current ??= {
      center: map.getCenter(),
      zoom: map.getZoom(),
      pitch: map.getPitch(),
      bearing: map.getBearing(),
      padding: map.getPadding(),
    };
    if (isDetailOpen) return;
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const fit = fitTrip(chain, { width, height }, padding);
    if (fit) map.easeTo({ ...fit, padding, bearing: 0, pitch: 0, duration });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMapReady, isPreviewing, boundsKey, isDetailOpen, inTripActive]);
}
