import { InTripView } from '../components/intrip/InTripView';
import { MapLegend } from '../components/map/MapLegend';
import { MapView } from '../components/map/MapView';
import { RadarTimeline } from '../components/map/RadarTimeline';
import { ResultsPanel } from '../components/panel/ResultsPanel';
import { AppNav } from '../components/widgets/AppNav';
import { BannedCountriesSheet } from '../components/widgets/BannedCountriesSheet';
import { ScoreInfoSheet } from '../components/widgets/ScoreInfoSheet';
import { SearchDialog } from '../components/widgets/SearchDialog';
import { LocationBar, TopControls } from '../components/widgets/TopControls';
import { WeatherLayerControl } from '../components/widgets/WeatherLayerControl';
import { WelcomeOverlay } from '../components/widgets/WelcomeOverlay';
import { useAirports } from '../hooks/useAirports';
import { useIsMobile } from '../hooks/useMediaQuery';
import { usePinnedPlaces } from '../hooks/usePinnedPlaces';
import { useSharedPlace } from '../hooks/useSharedPlace';
import { useSharedTrip } from '../hooks/useSharedTrip';
import { useSunnyPlaces } from '../hooks/useSunnyPlaces';
import { useAppStore } from '../state/store';

export default function App() {
  const origin = useAppStore((s) => s.origin);
  const inTripActive = useAppStore((s) => s.inTripActive);
  const isMobile = useIsMobile();
  useSharedTrip();
  useSharedPlace();
  const { results, home, isLoading, isFetching, error } = useSunnyPlaces();
  const { pinnedScored, isLoading: isPinsLoading } = usePinnedPlaces();
  const { airports } = useAirports();
  const busy = isFetching || isPinsLoading;

  return (
    <div className="app">
      <MapView results={results} pinned={pinnedScored} airports={airports} />
      {inTripActive ? (
        // The In-Trip follow view takes over the whole surface: the map switches
        // to follow mode underneath (MapView reads the session from the store),
        // and the finder chrome is replaced by the driving heads-up.
        <InTripView />
      ) : origin ? (
        <>
          {/* Mobile keeps only the location bar afloat; filters live in the drawer
              header, and the overlay toggle folds inline into the bar's single
              icon row so nothing floats loose in the corner to overlap it. */}
          {isMobile ? (
            <header className="top-controls">
              <LocationBar isFetching={busy} mobile />
            </header>
          ) : (
            <>
              <TopControls isFetching={busy} />
              <WeatherLayerControl />
            </>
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
        <WelcomeOverlay />
      )}
      <SearchDialog />
      <ScoreInfoSheet />
      <BannedCountriesSheet />
    </div>
  );
}
