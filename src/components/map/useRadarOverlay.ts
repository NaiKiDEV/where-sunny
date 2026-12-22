import { useEffect, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { fetchRadarIndex, RADAR_REFRESH_MS, radarFrames } from '../../core/radar/rainviewer';
import { useAppStore, type OverlayMode } from '../../state/store';
import type { Basemap } from './basemap';
import { updateRadarLayer } from './radarLayer';

const RADAR_PLAY_INTERVAL_MS = 600;

interface RadarOverlayOptions {
  mapRef: RefObject<MapLibreMap | null>;
  radarFrameUrlsRef: RefObject<string[]>;
  basemap: Basemap | null;
  overlay: OverlayMode;
  radarPlaying: boolean;
  radarFrameIndex: number;
  inTripActive: boolean;
  pageVisible: boolean;
}

export function useRadarOverlay({
  mapRef,
  radarFrameUrlsRef,
  basemap,
  overlay,
  radarPlaying,
  radarFrameIndex,
  inTripActive,
  pageVisible,
}: RadarOverlayOptions): void {
  useEffect(() => {
    const map = mapRef.current;
    if (!basemap || !map) return;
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
  }, [basemap, overlay, inTripActive, pageVisible]);

  useEffect(() => {
    if (overlay !== 'radar' || !radarPlaying || inTripActive || !pageVisible) return;
    const timer = window.setInterval(() => {
      useAppStore.getState().stepRadarFrame();
    }, RADAR_PLAY_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [overlay, radarPlaying, inTripActive, pageVisible]);

  useEffect(() => {
    const map = mapRef.current;
    if (!basemap || !map || overlay !== 'radar') return;
    const url = radarFrameUrlsRef.current[radarFrameIndex];
    if (url) updateRadarLayer(map, url);
  }, [basemap, overlay, radarFrameIndex]);
}
