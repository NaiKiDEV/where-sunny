import { type ReactNode, useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Drawer } from 'vaul';
import { forecastHorizon } from '../../core/dates/horizon';
import type { DateRange } from '../../core/dates/range';
import type { Place, ScoredPlace } from '../../core/types';
import { useLocalDate } from '../../hooks/useLocalDate';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { usePreviewPlace } from '../../hooks/usePreviewPlace';
import { useTravelDates } from '../../hooks/useTravelDates';
import { countryFlag, formatWeekendDate } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { FilterControls } from '../widgets/TopControls';
import { PlaceDetail } from './PlaceDetail';
import { RankedWindowsView } from './RankedWindowsView';
import { ResultsList } from './ResultsList';
import { TripsView } from './TripsView';
import { WatchDatesButton } from './WatchDatesButton';
import { WatchingView } from './WatchingView';
import { YouView } from './YouView';

interface DetailLoadingProps {
  place: Place;
  error: Error | null;
  note: string | null;
  range: DateRange;
  onBack: () => void;
}

function DetailLoading({ place, error, note, range, onBack }: DetailLoadingProps) {
  return (
    <div className="place-detail">
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button type="button" className="back-button" onClick={onBack} aria-label="Back">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <h2 className="place-detail-name">
            {place.name} <span className="place-flag">{countryFlag(place.country)}</span>
          </h2>
        </div>
      </header>
      {error ? (
        <p className="place-detail-sub" role="alert">
          Couldn't load this forecast - check your connection and try again.
        </p>
      ) : note ? (
        <>
          <p className="place-detail-sub">{note}</p>
          {/* The one moment following a span is obviously worth it: the user
              picked dates the forecast cannot reach yet. The button gates
              itself, so the row collapses when the dates are simply past. */}
          <div className="place-detail-actions watch-dates-row">
            <WatchDatesButton place={place} range={range} />
          </div>
        </>
      ) : (
        <>
          <p className="place-detail-sub">Loading forecast…</p>
          <div className="results-skeleton" aria-label="Loading forecast">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="skeleton-card" />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const LIP_SNAP = 0.08;
const SNAP_POINTS = [LIP_SNAP, 0.4, 0.96];
const DEFAULT_SNAP = 0.4;
const TOP_SNAP = SNAP_POINTS[SNAP_POINTS.length - 1];

interface ResultsPanelProps {
  results: ScoredPlace[];
  pinnedScored: ScoredPlace[];
  home: ScoredPlace | null;
  isLoading: boolean;
  error: Error | null;
}

export function ResultsPanel({ results, pinnedScored, home, isLoading, error }: ResultsPanelProps) {
  const isMobile = useIsMobile();
  const selectedPlaceKey = useAppStore((s) => s.selectedPlaceKey);
  const previewPlace = useAppStore((s) => s.previewPlace);
  const closeDetail = useAppStore((s) => s.closeDetail);
  const searchMode = useAppStore((s) => s.searchMode);
  const tab = useAppStore((s) => s.tab);
  const bannedManagerOpen = useAppStore((s) => s.bannedManagerOpen);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const { range, dates } = useTravelDates(timeWindow);
  const todayIso = useLocalDate();
  const preview = usePreviewPlace();
  const [snap, setSnap] = useState<number | string | null>(DEFAULT_SNAP);
  const [rankingOpen, setRankingOpen] = useState(false);

  const isExploreExpanded = isMobile && snap === TOP_SNAP;

  const isAtLip = isMobile && snap === LIP_SNAP;

  const unforecastableNote =
    dates.length > 0
      ? null
      : range.end < todayIso
        ? 'Those travel dates have passed - pick new dates to see this forecast.'
        : `Forecasts reach ${formatWeekendDate(forecastHorizon(todayIso).end)} - these travel dates are past that.`;

  const selected =
    pinnedScored.find((r) => r.place.key === selectedPlaceKey) ??
    results.find((r) => r.place.key === selectedPlaceKey) ??
    (home?.place.key === selectedPlaceKey ? home : null);

  const isDetail = previewPlace !== null || selected !== null;
  const detailKey = previewPlace?.key ?? selectedPlaceKey;

  useEffect(() => {
    if (isLoading) return;
    if (selectedPlaceKey !== null && previewPlace === null && selected === null) {
      closeDetail();
    }
  }, [isLoading, selectedPlaceKey, previewPlace, selected, closeDetail]);

  const tabKey = tab === 'explore' ? null : tab;
  const takeoverKey = detailKey ?? tabKey ?? (rankingOpen ? 'ranking' : null);
  useEffect(() => {
    if (!takeoverKey) return;
    setSnap((current) =>
      typeof current === 'number' && current >= DEFAULT_SNAP ? current : DEFAULT_SNAP,
    );
  }, [takeoverKey]);

  const viewKey = detailKey ?? tabKey ?? (rankingOpen ? 'ranking' : 'list');

  let content: ReactNode;
  if (previewPlace) {
    content = preview.scored ? (
      <PlaceDetail key={preview.scored.place.key} scored={preview.scored} />
    ) : (
      <DetailLoading
        place={previewPlace}
        error={preview.error}
        note={unforecastableNote}
        range={range}
        onBack={closeDetail}
      />
    );
  } else if (selected) {
    content = <PlaceDetail key={selected.place.key} scored={selected} />;
  } else if (tab === 'trips') {
    content = <TripsView />;
  } else if (tab === 'watching') {
    content = <WatchingView />;
  } else if (tab === 'you') {
    content = <YouView />;
  } else if (rankingOpen) {
    content = (
      <RankedWindowsView
        results={results}
        pinnedScored={pinnedScored}
        onBack={() => setRankingOpen(false)}
      />
    );
  } else {
    content = (
      <ResultsList
        results={results}
        pinnedScored={pinnedScored}
        home={home}
        isLoading={isLoading}
        error={error}
        onOpenRanking={() => setRankingOpen(true)}
        isExpanded={isExploreExpanded}
      />
    );
  }

  const view = (
    <div key={viewKey} className="panel-view reveal">
      {content}
    </div>
  );

  if (!isMobile) {
    return <aside className="results-panel">{view}</aside>;
  }

  if (searchMode !== null || bannedManagerOpen) return null;

  return (
    <Drawer.Root
      open
      modal={false}
      dismissible={false}
      snapPoints={SNAP_POINTS}
      activeSnapPoint={snap}
      setActiveSnapPoint={setSnap}
      snapToSequentialPoint
    >
      {/* No Drawer.Portal: rendering the sheet inline keeps it inside .app's
          stacking context, so the top-bar popovers (which lift to --z-overlay
          within .app) can paint above it. Portaled to <body>, the sheet sat at
          --z-panel in the root context and covered every popover. .app has no
          transform/filter/contain, so its overflow:hidden can't clip this
          position:fixed sheet. Modals stay body-portaled and above everything. */}
      <Drawer.Content className="drawer-content" aria-describedby={undefined}>
        <Drawer.Title className="visually-hidden">Sunny places</Drawer.Title>
        {/* vaul's own handle: drags the sheet and taps cycle through snap points. */}
        <Drawer.Handle className="drawer-handle" />
        {/* Filters ride along inside the sheet so day/range/comfort stay reachable
            while browsing. Explore only: they filter the finder, and nothing on
            Trips, Watching or You answers to them. */}
        {!isDetail && tab === 'explore' && (
          <div className="drawer-controls">
            <FilterControls variant="inset" exactDates={false} />
          </div>
        )}
        <div className={`drawer-scroll${isAtLip ? ' is-locked' : ''}`}>{view}</div>
      </Drawer.Content>
    </Drawer.Root>
  );
}
