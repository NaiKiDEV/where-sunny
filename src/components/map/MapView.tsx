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
/** How long to wait after a pan/zoom settles before refetching arrow data. */
const ARROW_MOVE_DEBOUNCE_MS = 400;
/** Above this zoom the whole 6×4 grid falls inside one forecast cell, so every
 *  arrow would read the same steering wind. MIN_ARROW_ZOOM guards the other end. */
const MAX_ARROW_ZOOM = 10;
/** Radar playback cadence: one frame step per this interval while playing. */
const RADAR_PLAY_INTERVAL_MS = 600;
/** Hold this long (ms) on touch without moving to open a point. We time the hold
    ourselves because the browser's contextmenu-on-hold never fires in the touch
    emulator and is unreliable on real phones (iOS shows a text callout instead). */
const LONG_PRESS_MS = 500;
/** A touch that drifts more than this many px is a pan, and cancels the press. */
const LONG_PRESS_MOVE_TOLERANCE = 10;
/** In-Trip follow camera: a driving-scale zoom, a forward tilt, and an ease that
 * roughly matches the GPS fix cadence so the map glides rather than jumps. */
const NAV_ZOOM = 15;
const NAV_PITCH = 55;
const NAV_EASE_MS = 900;
/** Below this much movement a fix is GPS jitter, not travel: a parked car would
 *  otherwise ease the camera every second for as long as it sits there. */
const NAV_DEADBAND_KM = 0.01;
/** Heading noise under this many degrees counts as the same direction of travel. */
const NAV_DEADBAND_HEADING_DEG = 3;

/**
 * queryRenderedFeatures can throw "Out of bounds..." from MapLibre when a
 * queried GeoJSON source currently holds an empty tile - results not loaded
 * yet, or a layer's source sitting empty between updates (the wind-arrow source
 * when arrows are off or zoomed out). A failed hit-test just means "nothing
 * here", so treat a throw as no features rather than letting it surface.
 */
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

/** map.getLayer reads through the style, which is gone after map.remove(). */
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

// The live-position puck for the In-Trip follow view: a directional arrow that
// rotates to the driver's heading (rotationAlignment 'map', so it turns with the
// world, not the screen). Fill/shadow come from intrip.css.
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

// The DOM marker for whatever detail is open: a filled teardrop (lucide
// "map-pin" path) with a cream eye. Sun-toned and clearly distinct from the
// user's ink dot + sun pulse; fills/rim/shadow come from map.css so it stays
// token-driven. The tip sits at the bottom of the box (marker anchor 'bottom'),
// so it points at the exact coordinate.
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

// Basemap (OpenMapTiles) settlement label layers, richest first. A long-press
// borrows a name straight from these already-rendered symbols so a tapped town
// keeps its real name with no extra request. `label_other` catches
// hamlet/suburb/locality/etc.; state/country labels are excluded as too broad
// to name a single point.
const SETTLEMENT_LABEL_LAYERS = [
  'label_city_capital',
  'label_city',
  'label_town',
  'label_village',
  'label_other',
];
// px around the press to catch a nearby label (roughly a touch target).
const LABEL_HIT_RADIUS = 34;
// Localized name first (matches what's drawn on the map), then Latin/English.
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

/**
 * Nearest basemap settlement label to a press, with its own point coords so the
 * pin snaps to the labeled place rather than the raw tap. Returns null when no
 * named place symbol sits within {@link LABEL_HIT_RADIUS} of the press.
 */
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
    // place labels rarely carry country data, but pass it through when present.
    const info: PointLabel = { name };
    const country = props['country'];
    if (typeof country === 'string' && country.trim() !== '') info.country = country;
    const code = props['iso_a2'] ?? props['country_code'];
    if (typeof code === 'string' && code.trim() !== '') info.countryCode = code;
    best = { lat, lon, info };
  }
  return best;
}

// Shared "open a point" action for the touch long-press and desktop right-click:
// a ranked circle under the press wins (reuse that entry, no duplicate pin);
// otherwise open the point itself, borrowing a name from the basemap's own
// rendered labels when one sits nearby.
function openMapPoint(map: maplibregl.Map, point: maplibregl.Point, lngLat: maplibregl.LngLat): void {
  // getLayer throws once the map has been removed, which a long-press timer that
  // outlives the map would otherwise walk straight into.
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

// The FULL country collection is fetched once and cached so remounts and ban
// changes reuse it - only the (cheap) subset filter re-runs when the effective
// ban set changes. The overlay is non-critical, so a fetch failure resolves to
// an empty collection rather than throwing.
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
  // The single reused pin marking whatever detail is open (preview or selected);
  // mirrors userMarkerRef's lifecycle. Cleared when no detail is showing.
  const openMarkerRef = useRef<maplibregl.Marker | null>(null);
  // In-Trip follow view: the live-position heading puck, and the finder camera
  // snapshot taken on entry so exiting restores exactly where the map was.
  const navPuckRef = useRef<maplibregl.Marker | null>(null);
  // Where the follow camera was last sent, so a stream of near-identical fixes
  // from a stationary phone doesn't restart the ease every second. Cleared
  // whenever follow is off, so resuming it always moves the camera.
  const followTargetRef = useRef<{ coord: LatLon; bearing: number } | null>(null);
  const cameraSnapshotRef = useRef<{
    center: maplibregl.LngLat;
    zoom: number;
    pitch: number;
    bearing: number;
  } | null>(null);
  // Keyed lookup so the (once-registered) click handler can resolve an airport
  // hit to its full record without re-subscribing to the airports array.
  const airportsByKey = useRef<Map<string, Airport>>(new Map());
  const overlayFrameRef = useRef<number | null>(null);
  // Radar tile templates by frame index; kept out of the store (which holds only
  // frame times/kind) so the playback effects can swap tiles without re-renders.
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

  // The planned route drawn in follow mode: origin then ordered stops. Banned
  // stops are filtered out to match TripsView's drive chain exactly - a differing
  // chain would route through a stop the panel hides and would also miss the
  // cached OSRM response, costing a second request for a contradictory line.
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
  // Real road geometry for the same chain. Arrives after the first paint, so the
  // draw effect below depends on it and swaps the straight line for the road.
  const { geometry: tripRouteLine } = useDriveRoute(tripChain.length >= 2 ? tripChain : null);

  const fitPadding: FitPadding = isMobile
    ? { top: 130, bottom: Math.round(window.innerHeight * 0.28), left: 36, right: 36 }
    : { top: 110, bottom: 60, left: 460, right: 70 };

  // The place whose detail is open: a previewed point/search result, or the
  // ranked place behind selectedPlaceKey (resolved from the current
  // results/pins). Drives the "open location" pin + centering; null while the
  // list is showing. previewPlace and selectedPlaceKey are mutually exclusive.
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
    // Touch long-press state (handlers below). longPressFired lets the click that
    // trails a hold's release be swallowed so it doesn't close what the hold just
    // opened.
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
      // A ranked place wins over an airport sharing the same spot; an airport
      // opens as a preview (its own forecast + detail), empty space closes.
      const placeHits = safeQueryRenderedFeatures(map, e.point, [PLACE_CIRCLES_LAYER]);
      if (placeHits.length > 0) {
        useAppStore.getState().selectPlace((placeHits[0].properties?.key as string) ?? null);
        return;
      }
      if (map.getLayer(AIRPORT_ICONS_LAYER)) {
        // Airports render as small plane icons, so query a few px around the click
        // instead of demanding a pixel-perfect hit, then take the nearest one.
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
    // Desktop right-click opens the point directly.
    map.on('contextmenu', (e) => openMapPoint(map, e.point, e.lngLat));

    // Touch long-press: a stationary single-finger hold past LONG_PRESS_MS opens
    // that point. A second finger, a drag past tolerance, or an early lift cancels
    // it. This is what makes hold-to-open work on phones and in the touch
    // emulator, where the browser's contextmenu-on-hold can't be relied on.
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

  // Selection is feature state plus a one-feature label source, so a tap never
  // rebuilds the place collection. Re-runs as forecasts stream so the emphasized
  // score stays in step with the circle underneath it.
  useEffect(() => {
    if (isMapReady && mapRef.current) updateSelectedPlace(mapRef.current, selectedScored);
  }, [isMapReady, selectedScored]);

  // airport reference layer: always shown, brought forward (emphasized) in
  // flight mode - the tier you'd actually fly for. Data and emphasis are separate
  // effects: switching tier must not re-tile 4,000+ unchanged features.
  useEffect(() => {
    airportsByKey.current = new Map(airports.map((a) => [a.key, a]));
    if (isMapReady && mapRef.current) updateAirports(mapRef.current, airports);
  }, [isMapReady, airports]);

  useEffect(() => {
    if (isMapReady && mapRef.current) updateAirportEmphasis(mapRef.current, tier === 'flight');
  }, [isMapReady, tier]);

  // banned-country overlay: fetch all countries once, then repaint the banned
  // subset whenever the effective ban set changes so user picks shade at once.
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

  // Coalesce overlay refreshes to one per frame: as forecasts stream in,
  // results/pinned change in bursts and each field rebuild kicks off an async
  // image decode. Superseding an in-flight decode makes MapLibre log an aborted
  // "source image could not be decoded" error, so collapse bursts to the latest.
  useEffect(() => {
    if (!isMapReady || !mapRef.current) return;
    if (overlayFrameRef.current !== null) cancelAnimationFrame(overlayFrameRef.current);
    overlayFrameRef.current = requestAnimationFrame(() => {
      overlayFrameRef.current = null;
      // Radar mode paints provider tiles instead, so the forecast wash goes dark.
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

  // Live rain radar: entering radar mode loads the full past+nowcast frame list
  // (for the timeline to scrub) and paints "now", refreshing on a fixed cadence;
  // leaving hides the layer and clears playback. Radar is non-critical, so a
  // failed load just keeps whatever is already shown. Tile templates live in a
  // ref; the store carries only frame times/kind + the playhead.
  //
  // The refresh stops while the page is hidden or the In-Trip view owns the map:
  // radar mode is persisted, so a driver who left it on would otherwise pull a
  // fresh index - and a fresh set of tiles - the whole way. The last painted
  // frame stays put, and the effect picks its cadence back up on return.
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
          // Home to "now" on first load or while paused; never yank a playing
          // animation off its current frame.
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

  // Radar playback: while playing, step the shared playhead on a fixed cadence.
  // The render effect below turns each index into a tile swap, so stepping on a
  // hidden page or behind the In-Trip view would be pure background downloads.
  // radarPlaying stays true, and the loop resumes where it left off.
  useEffect(() => {
    if (overlay !== 'radar' || !radarPlaying || inTripActive || !pageVisible) return;
    const timer = window.setInterval(() => {
      useAppStore.getState().stepRadarFrame();
    }, RADAR_PLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [overlay, radarPlaying, inTripActive, pageVisible]);

  // Paint the frame the playhead points at (scrubbed or stepped by playback).
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || overlay !== 'radar') return;
    const url = radarFrameUrlsRef.current[radarFrameIndex];
    if (url) updateRadarLayer(map, url);
  }, [isMapReady, overlay, radarFrameIndex]);

  // Rain-movement arrows: only while enabled AND zoomed to a regional scale, so
  // a continental view never pulls a wall of wind data. A coarse grid over the
  // current viewport feeds one Open-Meteo request; pans/zooms refetch after a
  // debounce. Arrows are non-critical, so a failed fetch keeps the last frame.
  //
  // Never in the In-Trip view: its follow camera eases on every GPS fix, and each
  // ease ends in a moveend, so the debounce would never coalesce and the drive
  // would fetch a steering grid roughly once a second over cellular - for a
  // viewport a few hundred metres wide, where the field means nothing anyway.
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
    // Follow mode owns the camera + markers; don't let the radius fit fight it.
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

  // "Open location" pin: mark whatever detail is open (previewed point OR
  // selected ranked place) with a single reused marker, always on top of the
  // score circles. Depends on the resolved coords so it appears/moves as the
  // open place changes and lifts off when the detail closes (coords -> null).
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

  // Center whatever detail opens into the map area the chrome leaves visible -
  // the desktop panel covers the left, the mobile drawer the bottom - by reusing
  // the same fitPadding regions, so the pin never lands behind them. Runs once
  // per open (keyed on detailKey), not on every forecast-stream update.
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map || openLng === null || openLat === null) return;
    if (useAppStore.getState().inTripActive) return;
    map.easeTo({ center: [openLng, openLat], duration: 500, padding: fitPadding });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMapReady, detailKey]);

  // In-Trip follow view: on entry, snapshot the finder camera, hide the origin
  // marker (the live puck replaces it), and draw the planned route. On exit,
  // clear the route + puck, restore the origin marker, and ease the camera back
  // to where the finder left it. chainKey redraws when the itinerary changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!isMapReady || !map) return;
    if (!inTripActive) {
      removeTripRoute(map);
      if (navPuckRef.current) {
        navPuckRef.current.remove();
        navPuckRef.current = null;
      }
      // The next trip must ease into follow even if it starts where this one ended.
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

  // Follow camera + heading puck: on each live fix, move the puck (and rotate it
  // to the heading); while following, ease the camera to the fix, tilted and
  // turned to face the direction of travel. Reduced motion gets a flat jump.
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

    // Follow was off, so the camera is wherever the user left it: the next fix
    // has to move it, however small the step.
    if (!inTripFollowing) {
      followTargetRef.current = null;
      return;
    }
    const bearing = headingDeg ?? map.getBearing();
    const last = followTargetRef.current;
    if (last !== null && haversineKm(last.coord, coord) < NAV_DEADBAND_KM) {
      // Shortest angular distance, so a heading wobbling across north reads as
      // the couple of degrees it is and not a near-full turn.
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

  // A manual pan/zoom/rotate/pitch (a real user gesture carries originalEvent;
  // our own easeTo does not) drops camera-follow so the user can inspect the map;
  // the recenter chip restores it. Pinch-zoom counts: without zoomstart the next
  // fix, about a second later, would haul the map back to NAV_ZOOM.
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
