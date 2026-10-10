import { lazy, type ReactNode, Suspense, useState } from 'react';
import { MapLegend } from '../components/map/MapLegend';
import { RadarTimeline } from '../components/map/RadarTimeline';
import { ResultsPanel } from '../components/panel/ResultsPanel';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { AppNav } from '../components/widgets/AppNav';
import { LocationBar } from '../components/widgets/LocationBar';
import { WeatherLayerControl } from '../components/widgets/WeatherLayerControl';
import { useAirports } from '../hooks/useAirports';
import { useIsMobile } from '../hooks/useMediaQuery';
import { usePinnedPlaces } from '../hooks/usePinnedPlaces';
import { useSharedPlace } from '../hooks/useSharedPlace';
import { useSharedTrip } from '../hooks/useSharedTrip';
import { useSunnyPlaces } from '../hooks/useSunnyPlaces';
import { useAppStore } from '../state/store';

type Loader<T> = () => Promise<{ default: T }>;

const loadMapView = () =>
  import('../components/map/MapView').then((m) => ({ default: m.MapView }));
const loadWelcomeOverlay = () =>
  import('../components/widgets/WelcomeOverlay').then((m) => ({ default: m.WelcomeOverlay }));
const loadInTripView = () =>
  import('../components/intrip/InTripView').then((m) => ({ default: m.InTripView }));
const loadSearchScreen = () =>
  import('../components/widgets/SearchScreen').then((m) => ({ default: m.SearchScreen }));
const loadScoreInfoSheet = () =>
  import('../components/widgets/ScoreInfoSheet').then((m) => ({ default: m.ScoreInfoSheet }));
const loadBannedCountriesSheet = () =>
  import('../components/widgets/BannedCountriesSheet').then((m) => ({
    default: m.BannedCountriesSheet,
  }));

const MapView = lazy(loadMapView);
const WelcomeOverlay = lazy(loadWelcomeOverlay);
const InTripView = lazy(loadInTripView);
const SearchScreen = lazy(loadSearchScreen);
const ScoreInfoSheet = lazy(loadScoreInfoSheet);
const BannedCountriesSheet = lazy(loadBannedCountriesSheet);

const IDLE_FALLBACK_MS = 2000;

function prefetch<T>(load: Loader<T>): void {
  load().catch(() => undefined);
}

function whenIdle(task: () => void): void {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(task);
  else setTimeout(task, IDLE_FALLBACK_MS);
}

prefetch(loadMapView);
if (!useAppStore.getState().origin) {
  prefetch(loadWelcomeOverlay);
  prefetch(loadSearchScreen);
}
whenIdle(() => {
  prefetch(loadSearchScreen);
  prefetch(loadScoreInfoSheet);
  prefetch(loadBannedCountriesSheet);
});

function useHasBeenTrue(flag: boolean): boolean {
  const [hasBeenTrue, setHasBeenTrue] = useState(flag);
  if (flag && !hasBeenTrue) setHasBeenTrue(true);
  return hasBeenTrue;
}

function LazySlot({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <Suspense fallback={null}>{children}</Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  const origin = useAppStore((s) => s.origin);
  const inTripActive = useAppStore((s) => s.inTripActive);
  const isSearchOpen = useAppStore((s) => s.searchMode !== null);
  const isScoreInfoOpen = useAppStore((s) => s.scoreInfoOpen);
  const isBannedManagerOpen = useAppStore((s) => s.bannedManagerOpen);
  const isMobile = useIsMobile();
  useSharedTrip();
  useSharedPlace();
  const { results, home, isLoading, isFetching, error } = useSunnyPlaces();
  const { pinnedScored, isLoading: isPinsLoading } = usePinnedPlaces();
  const { airports } = useAirports();
  const busy = isFetching || isPinsLoading;
  const hasOpenedSearch = useHasBeenTrue(isSearchOpen);
  const hasOpenedScoreInfo = useHasBeenTrue(isScoreInfoOpen);
  const hasOpenedBannedManager = useHasBeenTrue(isBannedManagerOpen);

  return (
    <div className="app">
      <LazySlot>
        <MapView results={results} pinned={pinnedScored} airports={airports} />
      </LazySlot>
      {inTripActive ? (
        <LazySlot>
          <InTripView />
        </LazySlot>
      ) : origin ? (
        <>
          {isMobile ? (
            <header className="top-controls">
              <LocationBar isFetching={busy} mobile />
            </header>
          ) : (
            <header className="top-controls">
              <LocationBar isFetching={busy} />
              <WeatherLayerControl />
            </header>
          )}
          <ResultsPanel
            results={results}
            pinnedScored={pinnedScored}
            home={home}
            isLoading={isLoading}
            error={error}
          />
          <MapLegend />
          <RadarTimeline />
          <AppNav />
        </>
      ) : (
        <LazySlot>
          <WelcomeOverlay />
        </LazySlot>
      )}
      {hasOpenedSearch && (
        <LazySlot>
          <SearchScreen />
        </LazySlot>
      )}
      {hasOpenedScoreInfo && (
        <LazySlot>
          <ScoreInfoSheet />
        </LazySlot>
      )}
      {hasOpenedBannedManager && (
        <LazySlot>
          <BannedCountriesSheet />
        </LazySlot>
      )}
    </div>
  );
}
