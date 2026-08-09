
const INDEX_URL = 'https://api.rainviewer.com/public/weather-maps.json';

export const RADAR_REFRESH_MS = 5 * 60 * 1000;

export const RADAR_TILE_MAX_ZOOM = 7;
export const RADAR_TILE_SIZE = 256;

const COLOR_SCHEME = 2;
const TILE_OPTIONS = '1_1';

export interface RadarFrame {
  time: number;
  path: string;
}

export interface RadarIndex {
  host: string;
  past: RadarFrame[];
  nowcast: RadarFrame[];
}

function parseFrames(value: unknown): RadarFrame[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (f): f is RadarFrame =>
      typeof (f as RadarFrame)?.time === 'number' && typeof (f as RadarFrame)?.path === 'string',
  );
}

export function parseRadarIndex(json: unknown): RadarIndex | null {
  const root = json as { host?: unknown; radar?: { past?: unknown; nowcast?: unknown } } | null;
  if (!root || typeof root.host !== 'string' || root.host === '') return null;
  return {
    host: root.host,
    past: parseFrames(root.radar?.past),
    nowcast: parseFrames(root.radar?.nowcast),
  };
}

export function latestPastFrame(index: RadarIndex): RadarFrame | null {
  let latest: RadarFrame | null = null;
  for (const frame of index.past) {
    if (!latest || frame.time > latest.time) latest = frame;
  }
  return latest;
}

export function frameTileUrl(host: string, frame: RadarFrame): string {
  return `${host}${frame.path}/${RADAR_TILE_SIZE}/{z}/{x}/{y}/${COLOR_SCHEME}/${TILE_OPTIONS}.png`;
}

export interface RadarFrameView {
  time: number;
  url: string;
  kind: 'past' | 'forecast';
}

export function radarFrames(index: RadarIndex): RadarFrameView[] {
  const toView = (kind: 'past' | 'forecast') => (frame: RadarFrame): RadarFrameView => ({
    time: frame.time,
    url: frameTileUrl(index.host, frame),
    kind,
  });
  return [...index.past.map(toView('past')), ...index.nowcast.map(toView('forecast'))];
}

export interface FetchRadarOptions {
  fetchImpl?: typeof fetch;
}

export async function fetchRadarIndex(opts: FetchRadarOptions = {}): Promise<RadarIndex> {
  const { fetchImpl = fetch } = opts;
  const res = await fetchImpl(INDEX_URL);
  if (!res.ok) throw new Error(`RainViewer index failed: HTTP ${res.status}`);
  const index = parseRadarIndex(await res.json());
  if (!index) throw new Error('RainViewer index: unexpected shape');
  return index;
}

export async function latestRadarTileUrl(opts: FetchRadarOptions = {}): Promise<string | null> {
  const index = await fetchRadarIndex(opts);
  const frame = latestPastFrame(index);
  return frame ? frameTileUrl(index.host, frame) : null;
}
