import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type { Airport } from '../../core/airports/types';
import { airportToPlace } from '../../core/airports/types';
import { TRAVEL_TIERS } from '../../core/candidates/tiers';
import type { Place, ScoredPlace } from '../../core/types';
import { useInTripTrip } from '../../hooks/useActiveTrip';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useDriveRoute } from '../../hooks/useDriveRoute';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { usePageVisible } from '../../hooks/usePageVisible';
import { useAppStore } from '../../state/store';
import {
  addAirportLayers,
  AIRPORT_ICONS_LAYER,
  updateAirportEmphasis,
  updateAirports,
} from './airportLayer';
import { bannedSubset, loadAllCountries, updateBannedCountries } from './bannedLayer';
import { openMapPoint, safeQueryRenderedFeatures, selectPlaceAt } from './mapInteractions';
import {
  addMapLayers,
  PLACE_CIRCLES_LAYER,
  updateOverlay,
  updatePlaces,
  updateSelectedPlace,
} from './mapLayers';
import { makeOpenPlaceMarkerElement, makeUserMarkerElement } from './mapMarkers';
import { cancelRadarFade } from './radarLayer';
import { fitToRadius, updateRadius, type FitPadding } from './radiusLayer';
import { useRadarOverlay } from './useRadarOverlay';
import { useTripCamera, type CameraSnapshot, type FollowTarget } from './useTripCamera';
import { useWindArrows } from './useWindArrows';
import { orderedStops } from '../../core/trip/trip';
import type { LatLon } from '../../core/types';

const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const EUROPE_CENTER: [number, number] = [15, 50];

const LONG_PRESS_MS = 500;

const LONG_PRESS_MOVE_TOLERANCE = 10;

interface MapViewProps {
  results: ScoredPlace[];
  pinned: ScoredPlace[];
  airports: Airport[];
}

export function MapView({ results, pinned, airports }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const openMarkerRef = useRef<maplibregl.Marker | null>(null);
  const navPuckRef = useRef<maplibregl.Marker | null>(null);
  const followTargetRef = useRef<FollowTarget | null>(null);
  const cameraSnapshotRef = useRef<CameraSnapshot | null>(null);
  const airportsByKey = useRef<Map<string, Airport>>(new Map());
  const overlayFrameRef = useRef<number | null>(null);
  const radarFrameUrlsRef = useRef<string[]>([]);
  const [isMapReady, setMapReady] = useState(false);

  const origin = useAppStore((s) => s.origin);
  const tier = useAppStore((s) => s.tier);
  const selectedPlaceKey = useAppStore((s) => s.selectedPlaceKey);
  const previewPlace = useAppStore((s) => s.previewPlace);
  const overlay = useAppStore((s) => s.overlay);
  const overlayStyle = useAppStore((s) => s.overlayStyle);
  const windArrows = useAppStore((s) => s.windArrows);
  const radarFrameIndex = useAppStore((s) => s.radarFrameIndex);
  const radarPlaying = useAppStore((s) => s.radarPlaying);
  const inTripActive = useAppStore((s) => s.inTripActive);
  const navFrame = useAppStore((s) => s.navFrame);
  const inTripFollowing = useAppStore((s) => s.inTripFollowing);
  const inTripTrip = useInTripTrip();
  const { codes: bannedCodes, isBanned } = useBannedFilter();
  const isMobile = useIsMobile();
  const pageVisible = usePageVisible();

  const activeTrip = inTripActive ? inTripTrip : null;
  const tripChain: LatLon[] = activeTrip
    ? [
        ...(activeTrip.origin ? [{ lat: activeTrip.origin.lat, lon: activeTrip.origin.lon }] : []),
        ...orderedStops(activeTrip)
          .filter((s) => !isBanned(s.place))
          .map((s) => ({ lat: s.place.lat, lon: s.place.lon })),
      ]
    : [];
  const chainKey = tripChain.map((c) => `${c.lat.toFixed(3)},${c.lon.toFixed(3)}`).join(';');
  const { geometry: tripRouteLine } = useDriveRoute(tripChain.length >= 2 ? tripChain : null);

  const fitPadding: FitPadding = isMobile
    ? { top: 130, bottom: Math.round(window.innerHeight * 0.28), left: 36, right: 36 }
    : { top: 12 + 44 + 16, bottom: 60, left: 16 + 400 + 44, right: 44 };

  const selectedScored: ScoredPlace | null =
    selectedPlaceKey !== null
      ? (results.find((r) => r.place.key === selectedPlaceKey) ??
        pinned.find((r) => r.place.key === selectedPlaceKey) ??
        null)
      : null;
  const openPlace: Place | null = previewPlace ?? selectedScored?.place ?? null;
  const openLng = openPlace ? openPlace.lon : null;
  const openLat = openPlace ? openPlace.lat : null;
  const detailKey = previewPlace?.key ?? selectedPlaceKey;

  useEffect(() => {
    if (!containerRef.current) return;
    const startOrigin = useAppStore.getState().origin;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE_URL,
      center: startOrigin ? [startOrigin.lon, startOrigin.lat] : EUROPE_CENTER,
      zoom: startOrigin ? 6 : 3.3,
      attributionControl: false,
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');

    map.on('load', () => {
      addMapLayers(map);
      addAirportLayers(map);
      setMapReady(true);
    });

    let pressTimer: number | null = null;
    let pressStart: maplibregl.Point | null = null;
    let longPressFired = false;
    const clearPress = () => {
      if (pressTimer !== null) window.clearTimeout(pressTimer);
      pressTimer = null;
      pressStart = null;
    };

    map.on('click', (e) => {
      if (longPressFired) {
        longPressFired = false;
        return;
      }
      if (!map.getLayer(PLACE_CIRCLES_LAYER)) return;
      if (selectPlaceAt(map, e.point)) return;
      if (map.getLayer(AIRPORT_ICONS_LAYER)) {
        const pad = 8;
        const airportHits = safeQueryRenderedFeatures(
          map,
          [
            [e.point.x - pad, e.point.y - pad],
            [e.point.x + pad, e.point.y + pad],
          ],
          [AIRPORT_ICONS_LAYER],
        );
        let airport: Airport | undefined;
        let bestDist = Infinity;
        for (const hit of airportHits) {
          const found = airportsByKey.current.get(hit.properties?.key as string);
          if (!found) continue;
          const p = map.project([found.lon, found.lat]);
          const dist = (p.x - e.point.x) ** 2 + (p.y - e.point.y) ** 2;
          if (dist < bestDist) {
            bestDist = dist;
            airport = found;
          }
        }
        if (airport) {
          useAppStore.getState().setPreviewPlace(airportToPlace(airport));
          return;
        }
      }
      useAppStore.getState().selectPlace(null);
    });
    map.on('contextmenu', (e) => openMapPoint(map, e.point, e.lngLat));

    map.on('touchstart', (e) => {
      clearPress();
      longPressFired = false;
      if (e.points.length !== 1) return;
      pressStart = e.point;
      const { point, lngLat } = e;
      pressTimer = window.setTimeout(() => {
        pressTimer = null;
        longPressFired = true;
        openMapPoint(map, point, lngLat);
      }, LONG_PRESS_MS);
    });
    map.on('touchmove', (e) => {
      if (pressStart === null) return;
      const drifted =
        e.points.length !== 1 ||
        Math.hypot(e.point.x - pressStart.x, e.point.y - pressStart.y) > LONG_PRESS_MOVE_TOLERANCE;
      if (drifted) clearPress();
    });
    map.on('touchend', clearPress);
    map.on('touchcancel', clearPress);
    for (const layer of [PLACE_CIRCLES_LAYER, AIRPORT_ICONS_LAYER]) {
      map.on('mouseenter', layer, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', layer, () => {
        map.getCanvas().style.cursor = '';
      });
    }

    mapRef.current = map;
    return () => {
      clearPress();
      cancelRadarFade();
      map.remove();
      mapRef.current = null;
      userMarkerRef.current = null;
      openMarkerRef.current = null;
      navPuckRef.current = null;
      cameraSnapshotRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isMapReady && mapRef.current) updatePlaces(mapRef.current, results, pinned);
  }, [isMapReady, results, pinned]);

  useEffect(() => {
    if (isMapReady && mapRef.current) updateSelectedPlace(mapRef.current, selectedScored);
  }, [isMapReady, selectedScored]);

  useEffect(() => {
    airportsByKey.current = new Map(airports.map((a) => [a.key, a]));
    if (isMapReady && mapRef.current) updateAirports(mapRef.current, airports);
  }, [isMapReady, airports]);

  useEffect(() => {
    if (isMapReady && mapRef.current) updateAirportEmphasis(mapRef.current, tier === 'flight');
  }, [isMapReady, tier]);

  useEffect(() => {
    if (!isMapReady) return;
    let cancelled = false;
    loadAllCountries().then((all) => {
      const map = mapRef.current;
      if (!cancelled && map) updateBannedCountries(map, bannedSubset(all, bannedCodes));
    });
    return () => {
      cancelled = true;
    };
  }, [isMapReady, bannedCodes]);

  useEffect(() => {
    if (!isMapReady || !mapRef.current) return;
    if (overlayFrameRef.current !== null) cancelAnimationFrame(overlayFrameRef.current);
    overlayFrameRef.current = requestAnimationFrame(() => {
      overlayFrameRef.current = null;
      const washMode = overlay === 'radar' ? 'off' : overlay;
      if (mapRef.current) updateOverlay(mapRef.current, results, pinned, washMode, overlayStyle);
    });
    return () => {
      if (overlayFrameRef.current !== null) {
        cancelAnimationFrame(overlayFrameRef.current);
        overlayFrameRef.current = null;
      }
    };
  }, [isMapReady, results, pinned, overlay, overlayStyle]);

  useRadarOverlay({
    mapRef,
    radarFrameUrlsRef,
    isMapReady,
    overlay,
    radarPlaying,
    radarFrameIndex,
    inTripActive,
    pageVisible,
  });

  useWindArrows({ mapRef, isMapReady, windArrows, inTripActive });

  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || !origin) return;
    if (useAppStore.getState().inTripActive) return;
    const radiusKm = TRAVEL_TIERS[tier].radiusKm;
    updateRadius(map, origin, radiusKm);
    if (!userMarkerRef.current) {
      userMarkerRef.current = new maplibregl.Marker({ element: makeUserMarkerElement() });
      userMarkerRef.current.setLngLat([origin.lon, origin.lat]).addTo(map);
    } else {
      userMarkerRef.current.setLngLat([origin.lon, origin.lat]);
    }
    fitToRadius(map, origin, radiusKm, fitPadding);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMapReady, origin, tier]);

  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) return;
    if (openLng === null || openLat === null) {
      if (openMarkerRef.current) {
        openMarkerRef.current.remove();
        openMarkerRef.current = null;
      }
      return;
    }
    if (!openMarkerRef.current) {
      openMarkerRef.current = new maplibregl.Marker({
        element: makeOpenPlaceMarkerElement(),
        anchor: 'bottom',
      });
      openMarkerRef.current.setLngLat([openLng, openLat]).addTo(map);
    } else {
      openMarkerRef.current.setLngLat([openLng, openLat]);
    }
  }, [isMapReady, openLng, openLat]);

  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || openLng === null || openLat === null) return;
    if (useAppStore.getState().inTripActive) return;
    map.easeTo({ center: [openLng, openLat], duration: 500, padding: fitPadding });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMapReady, detailKey]);

  useTripCamera({
    mapRef,
    userMarkerRef,
    navPuckRef,
    followTargetRef,
    cameraSnapshotRef,
    isMapReady,
    inTripActive,
    inTripFollowing,
    navFrame,
    tripChain,
    chainKey,
    tripRouteLine,
  });

  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || inTripActive) return;
    const app = map.getContainer().closest('.app');
    if (!app) return;
    const markMoving = () => app.classList.add('is-map-moving');
    const clearMoving = () => app.classList.remove('is-map-moving');
    map.on('movestart', markMoving);
    map.on('moveend', clearMoving);
    return () => {
      map.off('movestart', markMoving);
      map.off('moveend', clearMoving);
      clearMoving();
    };
  }, [isMapReady, inTripActive]);

  return <div ref={containerRef} className="map-container" aria-label="Map of sunny places" />;
}
