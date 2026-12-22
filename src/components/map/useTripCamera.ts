import { useEffect, type RefObject } from 'react';
import maplibregl from 'maplibre-gl';
import { haversineKm } from '../../core/geo';
import type { LatLon } from '../../core/types';
import { useAppStore, type NavFrame } from '../../state/store';
import type { Basemap } from './basemap';
import { makeNavPuckElement } from './mapMarkers';
import { prefersReducedMotion } from './reducedMotion';

const NAV_ZOOM = 15;
const NAV_PITCH = 55;
const NAV_EASE_MS = 900;
const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };

const NAV_DEADBAND_KM = 0.01;

const NAV_DEADBAND_HEADING_DEG = 3;

export interface FollowTarget {
  coord: LatLon;
  bearing: number;
}

export interface CameraSnapshot {
  center: maplibregl.LngLat;
  zoom: number;
  pitch: number;
  bearing: number;
  padding: maplibregl.PaddingOptions;
}

interface TripCameraOptions {
  mapRef: RefObject<maplibregl.Map | null>;
  userMarkerRef: RefObject<maplibregl.Marker | null>;
  navPuckRef: RefObject<maplibregl.Marker | null>;
  followTargetRef: RefObject<FollowTarget | null>;
  cameraSnapshotRef: RefObject<CameraSnapshot | null>;
  basemap: Basemap | null;
  inTripActive: boolean;
  inTripFollowing: boolean;
  navFrame: NavFrame | null;
}

export function useTripCamera({
  mapRef,
  userMarkerRef,
  navPuckRef,
  followTargetRef,
  cameraSnapshotRef,
  basemap,
  inTripActive,
  inTripFollowing,
  navFrame,
}: TripCameraOptions): void {
  useEffect(() => {
    const map = mapRef.current;
    if (!basemap || !map) return;
    if (!inTripActive) {
      if (navPuckRef.current) {
        navPuckRef.current.remove();
        navPuckRef.current = null;
      }
      followTargetRef.current = null;
      if (userMarkerRef.current) userMarkerRef.current.getElement().style.display = '';
      const snapshot = cameraSnapshotRef.current;
      if (snapshot) {
        if (prefersReducedMotion()) map.jumpTo(snapshot);
        else map.easeTo({ ...snapshot, duration: 600 });
        cameraSnapshotRef.current = null;
      }
      return;
    }
    if (!cameraSnapshotRef.current) {
      cameraSnapshotRef.current = {
        center: map.getCenter(),
        zoom: map.getZoom(),
        pitch: map.getPitch(),
        bearing: map.getBearing(),
        padding: map.getPadding(),
      };
    }
    if (userMarkerRef.current) userMarkerRef.current.getElement().style.display = 'none';
  }, [basemap, inTripActive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!basemap || !map || !inTripActive || !navFrame) return;
    const { coord, headingDeg } = navFrame;
    if (!navPuckRef.current) {
      navPuckRef.current = new maplibregl.Marker({
        element: makeNavPuckElement(),
        rotationAlignment: 'map',
      });
      navPuckRef.current.setLngLat([coord.lon, coord.lat]).addTo(map);
    } else {
      navPuckRef.current.setLngLat([coord.lon, coord.lat]);
    }
    if (headingDeg !== null) navPuckRef.current.setRotation(headingDeg);

    if (!inTripFollowing) {
      followTargetRef.current = null;
      return;
    }
    const bearing = headingDeg ?? map.getBearing();
    const last = followTargetRef.current;
    if (last !== null && haversineKm(last.coord, coord) < NAV_DEADBAND_KM) {
      const turned = Math.abs(((((last.bearing - bearing) % 360) + 540) % 360) - 180);
      if (turned < NAV_DEADBAND_HEADING_DEG) return;
    }
    followTargetRef.current = { coord, bearing };

    const reduced = prefersReducedMotion();
    const camera = {
      center: [coord.lon, coord.lat] as [number, number],
      zoom: NAV_ZOOM,
      pitch: reduced ? 0 : NAV_PITCH,
      bearing,
      padding: NO_PADDING,
    };
    if (reduced) map.jumpTo(camera);
    else map.easeTo({ ...camera, duration: NAV_EASE_MS, essential: true });
  }, [basemap, inTripActive, navFrame, inTripFollowing]);

  useEffect(() => {
    const map = mapRef.current;
    if (!basemap || !map || !inTripActive) return;
    const dropFollow = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) useAppStore.getState().setInTripFollowing(false);
    };
    const gestures = ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const;
    for (const gesture of gestures) map.on(gesture, dropFollow);
    return () => {
      for (const gesture of gestures) map.off(gesture, dropFollow);
    };
  }, [basemap, inTripActive]);
}
