import { useQuery } from '@tanstack/react-query';
import { destinationPoint, snapToGrid } from '../core/geo';
import { roadAheadFlags, type RoadFlag, type RoadSample } from '../core/roadahead/roadAhead';
import { temperatureTrend, type TempTrend } from '../core/roadahead/trend';
import type { LatLon } from '../core/types';
import { type AheadHour, fetchHourlyAhead } from '../core/weather/hourly';

/** Look-ahead sample distances (km) along the heading. */
const SAMPLE_OFFSETS_KM = [8, 20, 40];
/** Sampling never reaches past the next stop, plus this small tolerance (km). */
const OVERSHOOT_TOLERANCE_KM = 5;
/**
 * The live position is snapped to a ~15 km grid and heading to 30 deg buckets for
 * the query key, so we refetch only after meaningful travel/turn - not on every
 * GPS tick. The ETA only reselects which cached hour to read, so it stays out of
 * the key (no refetch when the ETA ticks down).
 */
const ANCHOR_GRID_DEG = 0.15;
const DEST_GRID_DEG = 0.05;
const HEADING_BUCKET_DEG = 30;
const STALE_MS = 8 * 60 * 1000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

export interface RouteAhead {
  /** Driving-condition flags along the road ahead (nearest distance each). */
  flags: RoadFlag[];
  /** Weather at the next stop, at the estimated arrival hour. Null with no data. */
  arrivalHour: AheadHour | null;
  /** Whether it's getting colder/warmer ahead, and to what. */
  tempTrend: TempTrend | null;
  /**
   * The look-ahead fetch is in flight and nothing has landed yet. Distinct from
   * "nothing to flag": the road-ahead strip must not report a clear road on the
   * strength of data it does not have.
   */
  pending: boolean;
}

interface UseRouteAheadParams {
  live: LatLon | null;
  headingDeg: number | null;
  nextStop: LatLon | null;
  distanceToNextKm: number | null;
  etaMinutes: number | null;
  enabled: boolean;
}

interface FetchResult {
  destHours: AheadHour[] | null;
  samples: { distanceKm: number; hours: AheadHour[] }[];
}

const EMPTY: RouteAhead = { flags: [], arrivalHour: null, tempTrend: null, pending: false };

/**
 * One batched, throttled hourly call covering the next stop plus a few points
 * along the heading, reduced to: arrival-time weather (at the ETA hour), the
 * road-ahead condition flags, and a near->far temperature trend. Returns empty
 * until data lands.
 */
export function useRouteAhead({
  live,
  headingDeg,
  nextStop,
  distanceToNextKm,
  etaMinutes,
  enabled,
}: UseRouteAheadParams): RouteAhead {
  const ready = enabled && live !== null && headingDeg !== null;
  const offsets = SAMPLE_OFFSETS_KM.filter(
    (km) => distanceToNextKm === null || km <= distanceToNextKm + OVERSHOOT_TOLERANCE_KM,
  );

  const destKey = nextStop
    ? `${snapToGrid(nextStop.lat, DEST_GRID_DEG)},${snapToGrid(nextStop.lon, DEST_GRID_DEG)}`
    : 'none';
  const anchorKey =
    ready && (offsets.length > 0 || nextStop !== null)
      ? `${snapToGrid(live.lat, ANCHOR_GRID_DEG)},${snapToGrid(live.lon, ANCHOR_GRID_DEG)},${Math.round(
          headingDeg / HEADING_BUCKET_DEG,
        )},${offsets.length},${destKey}`
      : null;

  const query = useQuery({
    queryKey: ['route-ahead', anchorKey],
    enabled: anchorKey !== null,
    staleTime: STALE_MS,
    queryFn: async (): Promise<FetchResult> => {
      const sampleCoords = offsets.map((km) => destinationPoint(live as LatLon, headingDeg as number, km));
      const coords = nextStop ? [nextStop, ...sampleCoords] : sampleCoords;
      const byPoint = await fetchHourlyAhead(coords);
      const destHours = nextStop ? (byPoint[0] ?? null) : null;
      const sampleStart = nextStop ? 1 : 0;
      const samples = offsets.map((distanceKm, i) => ({
        distanceKm,
        hours: byPoint[sampleStart + i] ?? [],
      }));
      return { destHours, samples };
    },
  });

  const data = query.data;
  // No anchor key = the query never ran (no fix, no heading, nothing to sample),
  // which is idle rather than pending.
  if (!data) return anchorKey === null ? EMPTY : { ...EMPTY, pending: true };

  const nowIdx = new Date().getHours();
  // Arrival hour clamped to end-of-day rather than wrapping past midnight, so a
  // long ETA never reads an earlier (already-past) hour of the same day.
  const arrivalIdx =
    etaMinutes !== null
      ? Math.min(nowIdx + Math.floor(etaMinutes / MINUTES_PER_HOUR), HOURS_PER_DAY - 1)
      : nowIdx;

  const arrivalHour = data.destHours ? pickHour(data.destHours, arrivalIdx) : null;
  const roadSamples: RoadSample[] = data.samples.map((s) => ({
    distanceKm: s.distanceKm,
    hour: pickHour(s.hours, nowIdx),
  }));
  const tempTrend = temperatureTrend(
    data.samples.map((s) => ({ distanceKm: s.distanceKm, tempC: pickHour(s.hours, nowIdx)?.temp ?? null })),
  );

  return { flags: roadAheadFlags(roadSamples), arrivalHour, tempTrend, pending: false };
}

function pickHour(hours: AheadHour[], idx: number): AheadHour | null {
  if (hours.length === 0) return null;
  return hours[Math.min(idx, hours.length - 1)] ?? hours[0] ?? null;
}
