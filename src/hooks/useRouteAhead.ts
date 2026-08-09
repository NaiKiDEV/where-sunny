import { useQuery } from '@tanstack/react-query';
import { destinationPoint, snapToGrid } from '../core/geo';
import { roadAheadFlags, type RoadFlag, type RoadSample } from '../core/roadahead/roadAhead';
import { temperatureTrend, type TempTrend } from '../core/roadahead/trend';
import type { LatLon } from '../core/types';
import { type AheadHour, fetchHourlyAhead } from '../core/weather/hourly';


const SAMPLE_OFFSETS_KM = [8, 20, 40];

const OVERSHOOT_TOLERANCE_KM = 5;

const ANCHOR_GRID_DEG = 0.15;
const DEST_GRID_DEG = 0.05;
const HEADING_BUCKET_DEG = 30;
const STALE_MS = 8 * 60 * 1000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

export interface RouteAhead {
  
  flags: RoadFlag[];
  
  arrivalHour: AheadHour | null;
  
  tempTrend: TempTrend | null;
  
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
  
  
  if (!data) return anchorKey === null ? EMPTY : { ...EMPTY, pending: true };

  const nowIdx = new Date().getHours();
  
  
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
