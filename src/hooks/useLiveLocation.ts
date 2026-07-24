import { useEffect, useRef, useState } from 'react';
import { bearingBetween, haversineKm } from '../core/geo';
import type { LatLon } from '../core/types';

const WATCH_TIMEOUT_MS = 15_000;
/** Accept a fix up to this old on the first callback so tracking starts fast. */
const WATCH_MAX_AGE_MS = 5_000;
/**
 * Minimum move (km) between fixes before we recompute course-over-ground. GPS
 * jitter while stopped is often tens of metres; below this we keep the last
 * heading so the puck doesn't spin in place. ~15 m.
 */
const MIN_MOVE_KM = 0.015;
/** Device speed (m/s) above which a reported compass heading is trusted over course. */
const MIN_REPORTED_HEADING_SPEED = 0.5;

export type LiveLocationStatus = 'idle' | 'locating' | 'tracking' | 'denied' | 'unavailable';

export interface LiveLocation {
  coord: LatLon | null;
  /** Degrees clockwise from north; null until we can infer a direction. */
  headingDeg: number | null;
  speedMps: number | null;
  accuracyM: number | null;
  status: LiveLocationStatus;
  error: string | null;
}

const IDLE: LiveLocation = {
  coord: null,
  headingDeg: null,
  speedMps: null,
  accuracyM: null,
  status: 'idle',
  error: null,
};

function describeError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Location is off - the trip view needs your position to follow along.';
    case err.POSITION_UNAVAILABLE:
      return "Can't get a location fix right now. Trying again…";
    default:
      return 'Locating timed out - still trying.';
  }
}

/**
 * Continuous position stream for the In-Trip view (unlike useGeolocation, which
 * is a one-shot for the finder). Heading is course-over-ground - the bearing
 * between recent fixes - which is reliable while driving and, crucially, needs
 * no DeviceOrientation permission. Falls back to the device's reported heading
 * when it is moving fast enough to trust it. Watching stops when `enabled` goes
 * false or the component unmounts.
 */
export function useLiveLocation(enabled: boolean): LiveLocation {
  const [state, setState] = useState<LiveLocation>(IDLE);
  const lastCoordRef = useRef<LatLon | null>(null);
  const headingRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      lastCoordRef.current = null;
      headingRef.current = null;
      setState(IDLE);
      return;
    }
    if (!('geolocation' in navigator)) {
      setState({ ...IDLE, status: 'unavailable', error: 'Location is not available on this device.' });
      return;
    }

    setState((s) => ({ ...s, status: 'locating', error: null }));
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const coord: LatLon = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        const reported = pos.coords.heading;
        const speed =
          typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed)
            ? pos.coords.speed
            : null;

        // Course-over-ground (bearing between fixes) is primary - it behaves
        // consistently across devices; the device's own heading is only a
        // fallback when we haven't moved enough to compute a course.
        let heading = headingRef.current;
        if (lastCoordRef.current && haversineKm(lastCoordRef.current, coord) >= MIN_MOVE_KM) {
          heading = bearingBetween(lastCoordRef.current, coord);
        } else if (
          typeof reported === 'number' &&
          Number.isFinite(reported) &&
          (speed ?? 0) > MIN_REPORTED_HEADING_SPEED
        ) {
          heading = reported;
        }
        headingRef.current = heading;
        lastCoordRef.current = coord;

        setState({
          coord,
          headingDeg: heading,
          speedMps: speed,
          accuracyM: pos.coords.accuracy ?? null,
          status: 'tracking',
          error: null,
        });
      },
      (err) => {
        setState({
          ...IDLE,
          status: err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable',
          error: describeError(err),
        });
      },
      { enableHighAccuracy: true, timeout: WATCH_TIMEOUT_MS, maximumAge: WATCH_MAX_AGE_MS },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [enabled]);

  return state;
}
