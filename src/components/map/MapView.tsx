import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import type { Airport } from '../../core/airports/types';
import { airportToPlace } from '../../core/airports/types';
import { TRAVEL_TIERS } from '../../core/candidates/tiers';
import type { Place, ScoredPlace } from '../../core/types';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useDriveRoute } from '../../hooks/useDriveRoute';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { usePageVisible } from '../../hooks/usePageVisible';
import { useTheme } from '../../hooks/useTheme';
import type { Theme } from '../../lib/appearance';
import { useAppStore } from '../../state/store';
import {
  addAirportLayers,
  AIRPORT_ICONS_LAYER,
  updateAirportEmphasis,
  updateAirports,
} from './airportLayer';
import { bannedSubset, loadAllCountries, updateBannedCountries } from './bannedLayer';
import { loadBasemap, type Basemap } from './basemap';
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
import { useMapTrip } from './useMapTrip';
import { useRadarOverlay } from './useRadarOverlay';
import { removeTripRoute, updateTripRoute } from './tripRouteLayer';
import { TRIP_STOPS_LAYER } from './tripStopsLayer';
import { useTripCamera, type CameraSnapshot, type FollowTarget } from './useTripCamera';
import { useTripPreview } from './useTripPreview';
import { useWindArrows } from './useWindArrows';

const EUROPE_CENTER: [number, number] = [15, 50];

const ATTRIBUTION_COLLAPSE_MS = 6000;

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
  const appliedThemeRef = useRef<Theme | null>(null);
  const [basemap, setBasemap] = useState<Basemap | null>(null);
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
  const { codes: bannedCodes } = useBannedFilter();
  const isMobile = useIsMobile();
  const pageVisible = usePageVisible();
  const theme = useTheme();

  const { chain: tripChain, previewStops, previewChain } = useMapTrip();
  const chainKey = tripChain.map((c) => `${c.lat.toFixed(3)},${c.lon.toFixed(3)}`).join(';');
  const { geometry: tripRouteLine } = useDriveRoute(tripChain.length >= 2 ? tripChain : null);

  const fitPadding: FitPadding = isMobile
    ? { top: 130, bottom: Math.round(window.innerHeight * 0.28), left: 36, right: 36 }
    : { top: 12 + 44 + 16, bottom: 60, left: 16 + 400 + 44, right: 44 };

  const tripPadding: FitPadding = isMobile
    ? { top: 124, bottom: Math.round(window.innerHeight * 0.4) + 44, left: 44, right: 44 }
    : { top: 96, bottom: 96, left: 16 + 400 + 72, right: 88 };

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
      center: startOrigin ? [startOrigin.lon, startOrigin.lat] : EUROPE_CENTER,
      zoom: startOrigin ? 6 : 3.3,
      attributionControl: false,
    });
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');

    map.on('style.load', () => {
      const loadedTheme = appliedThemeRef.current;
      if (!loadedTheme) return;
      addMapLayers(map, loadedTheme);
      addAirportLayers(map, loadedTheme);
      setBasemap({ theme: loadedTheme });
      setMapReady(true);
    });

    const collapseTimer = window.setTimeout(() => {
      const attribution = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
      attribution?.classList.remove('maplibregl-compact-show');
      attribution?.removeAttribute('open');
    }, ATTRIBUTION_COLLAPSE_MS);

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
    for (const layer of [PLACE_CIRCLES_LAYER, AIRPORT_ICONS_LAYER, TRIP_STOPS_LAYER]) {
      map.on('mouseenter', layer, () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', layer, () => {
        map.getCanvas().style.cursor = '';
      });
    }

    mapRef.current = map;
    return () => {
      window.clearTimeout(collapseTimer);
      clearPress();
      cancelRadarFade();
      map.remove();
      mapRef.current = null;
      userMarkerRef.current = null;
      openMarkerRef.current = null;
      navPuckRef.current = null;
      cameraSnapshotRef.current = null;
      appliedThemeRef.current = null;
      setBasemap(null);
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (appliedThemeRef.current === theme) return;
    let cancelled = false;
    loadBasemap(theme, appliedThemeRef.current === null ? 'light' : null)
      .then((loaded) => {
        const map = mapRef.current;
        if (cancelled || !map) return;
        appliedThemeRef.current = loaded.theme;
        setBasemap(null);
        map.setStyle(loaded.style, { diff: false });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [theme]);

  useEffect(() => {
    if (basemap && mapRef.current) updatePlaces(mapRef.current, results, pinned);
  }, [basemap, results, pinned]);

  useEffect(() => {
    if (basemap && mapRef.current) updateSelectedPlace(mapRef.current, selectedScored);
  }, [basemap, selectedScored]);

  useEffect(() => {
    airportsByKey.current = new Map(airports.map((a) => [a.key, a]));
    if (basemap && mapRef.current) updateAirports(mapRef.current, airports);
  }, [basemap, airports]);

  useEffect(() => {
    if (basemap && mapRef.current) updateAirportEmphasis(mapRef.current, tier === 'flight');
  }, [basemap, tier]);

  useEffect(() => {
    if (!basemap) return;
    let cancelled = false;
    loadAllCountries().then((all) => {
      const map = mapRef.current;
      if (!cancelled && map) updateBannedCountries(map, bannedSubset(all, bannedCodes));
    });
    return () => {
      cancelled = true;
    };
  }, [basemap, bannedCodes]);

  useEffect(() => {
    if (!basemap || !mapRef.current) return;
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
  }, [basemap, results, pinned, overlay, overlayStyle]);

  useRadarOverlay({
    mapRef,
    radarFrameUrlsRef,
    basemap,
    overlay,
    radarPlaying,
    radarFrameIndex,
    inTripActive,
    pageVisible,
  });

  useWindArrows({ mapRef, basemap, windArrows, inTripActive });

  useEffect(() => {
    if (!basemap || !mapRef.current || !origin) return;
    updateRadius(mapRef.current, origin, TRAVEL_TIERS[tier].radiusKm);
  }, [basemap, origin, tier]);

  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || !origin) return;
    if (useAppStore.getState().inTripActive) return;
    const radiusKm = TRAVEL_TIERS[tier].radiusKm;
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

  useEffect(() => {
    const map = mapRef.current;
    if (!basemap || !map) return;
    if (tripChain.length >= 2) updateTripRoute(map, tripChain, tripRouteLine, basemap.theme);
    else removeTripRoute(map);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basemap, chainKey, tripRouteLine]);

  useTripPreview({
    mapRef,
    userMarkerRef,
    cameraSnapshotRef,
    basemap,
    isMapReady,
    stops: previewStops,
    chain: previewChain,
    origin,
    inTripActive,
    isDetailOpen: openPlace !== null,
    padding: tripPadding,
  });

  useTripCamera({
    mapRef,
    userMarkerRef,
    navPuckRef,
    followTargetRef,
    cameraSnapshotRef,
    basemap,
    inTripActive,
    inTripFollowing,
    navFrame,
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
