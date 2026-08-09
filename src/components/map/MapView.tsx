import { useEffect, useRef, useState } from 'react';
import type { FeatureCollection } from 'geojson';
import maplibregl from 'maplibre-gl';
import type { Airport } from '../../core/airports/types';
import { airportToPlace } from '../../core/airports/types';
import { TRAVEL_TIERS } from '../../core/candidates/tiers';
import { haversineKm } from '../../core/geo';
import { buildPointPlace, type PointLabel } from '../../core/map/pointPlace';
import { fetchRadarIndex, RADAR_REFRESH_MS, radarFrames } from '../../core/radar/rainviewer';
import type { Place, ScoredPlace } from '../../core/types';
import {
  fetchSteeringWind,
  gridPoints,
  MIN_ARROW_ZOOM,
  type GridBounds,
} from '../../core/wind/steering';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useDriveRoute } from '../../hooks/useDriveRoute';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { usePageVisible } from '../../hooks/usePageVisible';
import { useAppStore } from '../../state/store';
import {
  addAirportLayers,
  addMapLayers,
  AIRPORT_ICONS_LAYER,
  fitToRadius,
  PLACE_CIRCLES_LAYER,
  updateAirportEmphasis,
  updateAirports,
  updateBannedCountries,
  updateOverlay,
  updatePlaces,
  updateRadius,
  updateSelectedPlace,
  type FitPadding,
} from './mapLayers';
import { cancelRadarFade, updateRadarLayer } from './radarLayer';
import { removeTripRoute, updateTripRoute } from './tripRouteLayer';
import { updateWindArrows } from './windArrowLayer';
import { orderedStops } from '../../core/trip/trip';
import type { LatLon } from '../../core/types';

const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const EUROPE_CENTER: [number, number] = [15, 50];

const ARROW_MOVE_DEBOUNCE_MS = 400;

const MAX_ARROW_ZOOM = 10;

const RADAR_PLAY_INTERVAL_MS = 600;

const LONG_PRESS_MS = 500;

const LONG_PRESS_MOVE_TOLERANCE = 10;

const NAV_ZOOM = 15;
const NAV_PITCH = 55;
const NAV_EASE_MS = 900;

const NAV_DEADBAND_KM = 0.01;

const NAV_DEADBAND_HEADING_DEG = 3;


function safeQueryRenderedFeatures(
  map: maplibregl.Map,
  geometry: maplibregl.PointLike | [maplibregl.PointLike, maplibregl.PointLike],
  layers: string[],
): maplibregl.MapGeoJSONFeature[] {
  try {
    return map.queryRenderedFeatures(geometry, { layers });
  } catch {
    return [];
  }
}


function hasLayer(map: maplibregl.Map, id: string): boolean {
  try {
    return map.getLayer(id) !== undefined;
  } catch {
    return false;
  }
}

function makeUserMarkerElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'user-marker';
  el.innerHTML = '<div class="user-marker-pulse"></div><div class="user-marker-dot"></div>';
  return el;
}




function makeNavPuckElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'nav-puck';
  el.innerHTML =
    '<svg viewBox="0 0 24 24" class="nav-puck-arrow" aria-hidden="true">' +
    '<path d="M12 2 L19 20 L12 16 L5 20 Z"/>' +
    '</svg>';
  return el;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}






function makeOpenPlaceMarkerElement(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'open-place-marker';
  el.innerHTML =
    '<svg viewBox="0 0 24 24" class="open-place-marker-pin" aria-hidden="true">' +
    '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/>' +
    '<circle cx="12" cy="10" r="3" class="open-place-marker-eye"/>' +
    '</svg>';
  return el;
}






const SETTLEMENT_LABEL_LAYERS = [
  'label_city_capital',
  'label_city',
  'label_town',
  'label_village',
  'label_other',
];

const LABEL_HIT_RADIUS = 34;

const LABEL_NAME_KEYS = ['name', 'name:latin', 'name:en'];

interface NearbyLabel {
  lat: number;
  lon: number;
  info: PointLabel;
}

function labelName(props: Record<string, unknown>): string | null {
  for (const key of LABEL_NAME_KEYS) {
    const value = props[key];
    if (typeof value === 'string' && value.trim() !== '') return value.trim();
  }
  return null;
}


function nearbyPlaceLabel(map: maplibregl.Map, point: maplibregl.Point): NearbyLabel | null {
  const present = SETTLEMENT_LABEL_LAYERS.filter((id) => map.getLayer(id));
  if (present.length === 0) return null;
  const box: [maplibregl.PointLike, maplibregl.PointLike] = [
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





function openMapPoint(map: maplibregl.Map, point: maplibregl.Point, lngLat: maplibregl.LngLat): void {
  
  
  if (!hasLayer(map, PLACE_CIRCLES_LAYER)) return; // style still loading or gone
  const store = useAppStore.getState();
  const placeHits = safeQueryRenderedFeatures(map, point, [PLACE_CIRCLES_LAYER]);
  if (placeHits.length > 0) {
    store.selectPlace((placeHits[0].properties?.key as string) ?? null);
    return;
  }
  const label = nearbyPlaceLabel(map, point);
  const lat = label ? label.lat : lngLat.lat;
  const lon = label ? label.lon : lngLat.lng;
  store.setPreviewPlace(buildPointPlace(lat, lon, label?.info));
}

const EMPTY_COUNTRIES: FeatureCollection = { type: 'FeatureCollection', features: [] };





let allCountriesPromise: Promise<FeatureCollection> | null = null;

function loadAllCountries(): Promise<FeatureCollection> {
  if (!allCountriesPromise) {
    allCountriesPromise = fetch(`${import.meta.env.BASE_URL}data/countries.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`countries.json: HTTP ${res.status}`);
        return res.json() as Promise<FeatureCollection>;
      })
      .catch(() => EMPTY_COUNTRIES);
  }
  return allCountriesPromise;
}

function bannedSubset(all: FeatureCollection, codes: ReadonlySet<string>): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: all.features.filter((f) => {
      const code = f.properties?.code;
      return typeof code === 'string' && codes.has(code.toUpperCase());
    }),
  };
}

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
  
  
  
  const followTargetRef = useRef<{ coord: LatLon; bearing: number } | null>(null);
  const cameraSnapshotRef = useRef<{
    center: maplibregl.LngLat;
    zoom: number;
    pitch: number;
    bearing: number;
  } | null>(null);
  
  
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
  const inTripTripId = useAppStore((s) => s.inTripTripId);
  const navFrame = useAppStore((s) => s.navFrame);
  const inTripFollowing = useAppStore((s) => s.inTripFollowing);
  const trips = useAppStore((s) => s.trips);
  const { codes: bannedCodes, isBanned } = useBannedFilter();
  const isMobile = useIsMobile();
  const pageVisible = usePageVisible();

  
  
  
  
  const activeTrip = inTripActive ? (trips.find((t) => t.id === inTripTripId) ?? null) : null;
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
    : { top: 110, bottom: 60, left: 460, right: 70 };

  
  
  
  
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
      attributionControl: {
        compact: true,
        customAttribution: 'Weather: Open-Meteo · Places: GeoNames · Airports: OurAirports · Radar: RainViewer',
      },
    });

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
        longPressFired = false; // tail of a long-press - swallow it
        return;
      }
      if (!map.getLayer(PLACE_CIRCLES_LAYER)) return; // style still loading
      
      
      const placeHits = safeQueryRenderedFeatures(map, e.point, [PLACE_CIRCLES_LAYER]);
      if (placeHits.length > 0) {
        useAppStore.getState().selectPlace((placeHits[0].properties?.key as string) ?? null);
        return;
      }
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
      if (e.points.length !== 1) return; // pinch / second finger is not a press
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

  
  
  
  
  
  
  
  
  
  
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) return;
    if (overlay !== 'radar') {
      updateRadarLayer(map, null);
      radarFrameUrlsRef.current = [];
      const store = useAppStore.getState();
      store.setRadarPlaying(false);
      store.setRadarFrames([]);
      return;
    }
    if (inTripActive || !pageVisible) return;
    let cancelled = false;
    const load = () => {
      fetchRadarIndex()
        .then((index) => {
          if (cancelled || !mapRef.current) return;
          const frames = radarFrames(index);
          if (frames.length === 0) return;
          radarFrameUrlsRef.current = frames.map((f) => f.url);
          const store = useAppStore.getState();
          const wasEmpty = store.radarFrames.length === 0;
          const lastPast = frames.map((f) => f.kind).lastIndexOf('past');
          const nowIdx = lastPast === -1 ? frames.length - 1 : lastPast;
          
          
          const targetIdx =
            wasEmpty || !store.radarPlaying
              ? nowIdx
              : Math.min(store.radarFrameIndex, frames.length - 1);
          store.setRadarFrames(frames.map((f) => ({ time: f.time, kind: f.kind })));
          store.setRadarFrameIndex(targetIdx);
          updateRadarLayer(mapRef.current, radarFrameUrlsRef.current[targetIdx]);
        })
        .catch(() => {});
    };
    load();
    const timer = window.setInterval(load, RADAR_REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isMapReady, overlay, inTripActive, pageVisible]);

  
  
  
  
  useEffect(() => {
    if (overlay !== 'radar' || !radarPlaying || inTripActive || !pageVisible) return;
    const timer = window.setInterval(() => {
      useAppStore.getState().stepRadarFrame();
    }, RADAR_PLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [overlay, radarPlaying, inTripActive, pageVisible]);

  
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || overlay !== 'radar') return;
    const url = radarFrameUrlsRef.current[radarFrameIndex];
    if (url) updateRadarLayer(map, url);
  }, [isMapReady, overlay, radarFrameIndex]);

  
  
  
  
  
  
  
  
  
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

  
  
  
  
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) return;
    if (!inTripActive) {
      removeTripRoute(map);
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
      };
    }
    if (userMarkerRef.current) userMarkerRef.current.getElement().style.display = 'none';
    updateTripRoute(map, tripChain.length >= 2 ? tripChain : null, tripRouteLine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMapReady, inTripActive, chainKey, tripRouteLine]);

  
  
  
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || !inTripActive || !navFrame) return;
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
      if (turned < NAV_DEADBAND_HEADING_DEG) return; // jitter from a standstill
    }
    followTargetRef.current = { coord, bearing };

    const reduced = prefersReducedMotion();
    const camera = {
      center: [coord.lon, coord.lat] as [number, number],
      zoom: NAV_ZOOM,
      pitch: reduced ? 0 : NAV_PITCH,
      bearing,
    };
    if (reduced) map.jumpTo(camera);
    else map.easeTo({ ...camera, duration: NAV_EASE_MS, essential: true });
  }, [isMapReady, inTripActive, navFrame, inTripFollowing]);

  
  
  
  
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || !inTripActive) return;
    const dropFollow = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent) useAppStore.getState().setInTripFollowing(false);
    };
    const gestures = ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart'] as const;
    for (const gesture of gestures) map.on(gesture, dropFollow);
    return () => {
      for (const gesture of gestures) map.off(gesture, dropFollow);
    };
  }, [isMapReady, inTripActive]);

  return <div ref={containerRef} className="map-container" aria-label="Map of sunny places" />;
}
