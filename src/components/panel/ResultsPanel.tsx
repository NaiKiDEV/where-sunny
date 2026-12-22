import {
  lazy,
  type ReactNode,
  type RefObject,
  Suspense,
  type UIEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft } from 'lucide-react';
import { Drawer } from 'vaul';
import { forecastHorizon } from '../../core/dates/horizon';
import type { DateRange } from '../../core/dates/range';
import type { Place, ScoredPlace } from '../../core/types';
import { useLocalDate } from '../../hooks/useLocalDate';
import { useIsMobile } from '../../hooks/useMediaQuery';
import { usePreviewPlace } from '../../hooks/usePreviewPlace';
import { useTravelDates } from '../../hooks/useTravelDates';
import { formatWeekendDate } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { Scrollbar } from '../ui/Scrollbar';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { PanelFooterSlot } from '../ui/PanelFooter';
import { FilterControls } from '../widgets/FilterControls';
import { PlaceDetail } from './PlaceDetail';
import { RankedWindowsView } from './RankedWindowsView';
import { ResultsList } from './ResultsList';
import { WatchDatesButton } from './WatchDatesButton';

const TripsView = lazy(() => import('./TripsView').then((m) => ({ default: m.TripsView })));
const WatchingView = lazy(() =>
  import('./WatchingView').then((m) => ({ default: m.WatchingView })),
);
const YouView = lazy(() => import('./YouView').then((m) => ({ default: m.YouView })));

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
      <header className="detail-bar">
        <button type="button" className="detail-bar-back" onClick={onBack} aria-label="Back">
          <ChevronLeft size={21} strokeWidth={2} aria-hidden />
        </button>
      </header>
      <div className="detail-hero">
        <div className="detail-hero-title">
          <h2 className="detail-hero-name">
            {place.name}
          </h2>
          {place.country && <p className="detail-hero-meta">{place.country}</p>}
        </div>
      </div>
      {error ? (
        <p className="place-detail-sub" role="alert">
          Couldn't load the forecast. Check your connection and try again.
        </p>
      ) : note ? (
        <>
          <p className="place-detail-sub">{note}</p>
          <div className="place-detail-actions watch-dates-row">
            <WatchDatesButton place={place} range={range} />
          </div>
        </>
      ) : (
        <>
          <p className="place-detail-sub">Loading forecast...</p>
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

interface ScrollRestoreProps {
  scrollRef: RefObject<HTMLDivElement | null>;
  offsetRef: RefObject<number> | null;
}

function ScrollRestore({ scrollRef, offsetRef }: ScrollRestoreProps) {
  useLayoutEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = offsetRef?.current ?? 0;
  }, [scrollRef, offsetRef]);
  return null;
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
  const [footerSlot, setFooterSlot] = useState<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const listOffsetRef = useRef(0);

  const isExploreExpanded = !isMobile || snap === TOP_SNAP;
  const isAtLip = isMobile && snap === LIP_SNAP;

  const unforecastableNote =
    dates.length > 0
      ? null
      : range.end < todayIso
        ? 'Your travel dates have passed. Pick new ones to see this forecast.'
        : `Forecasts reach ${formatWeekendDate(forecastHorizon(todayIso).end)}. Your travel dates are later than that.`;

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
  const isListView = viewKey === 'list';
  const rememberListOffset = (event: UIEvent<HTMLDivElement>) => {
    if (isListView) listOffsetRef.current = event.currentTarget.scrollTop;
  };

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
    content = (
      <TripsView
        onShowMap={isMobile && snap === TOP_SNAP ? () => setSnap(DEFAULT_SNAP) : undefined}
      />
    );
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
      <ErrorBoundary>
        <Suspense fallback={null}>
          {content}
          <ScrollRestore scrollRef={scrollRef} offsetRef={isListView ? listOffsetRef : null} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );

  if (!isMobile) {
    return (
      <PanelFooterSlot value={footerSlot}>
        <aside className="results-panel">
          {!isDetail && tab === 'explore' && (
            <div className="drawer-controls">
              <FilterControls variant="inset" exactDates />
            </div>
          )}
          <div className="sticky-edge" aria-hidden />
          <div ref={scrollRef} className="results-panel-scroll" onScroll={rememberListOffset}>
            {view}
          </div>
          <Scrollbar />
          <div ref={setFooterSlot} className="panel-footer-slot" />
        </aside>
      </PanelFooterSlot>
    );
  }

  if (searchMode !== null || bannedManagerOpen) return null;

  return (
    <PanelFooterSlot value={footerSlot}>
      <Drawer.Root
        open
        modal={false}
        dismissible={false}
        snapPoints={SNAP_POINTS}
        activeSnapPoint={snap}
        setActiveSnapPoint={(next) => setSnap(next ?? DEFAULT_SNAP)}
        snapToSequentialPoint
      >
        <Dialog.Root open modal={false}>
          <Drawer.Content className="drawer-content" aria-describedby={undefined}>
            <Drawer.Title className="visually-hidden">Sunny places</Drawer.Title>
            <Drawer.Handle className="drawer-handle" />
            {!isDetail && tab === 'explore' && (
              <div className="drawer-controls">
                <FilterControls variant="inset" exactDates={false} />
              </div>
            )}
            <div className="sticky-edge" aria-hidden />
            <div
              ref={scrollRef}
              className={`drawer-scroll${isAtLip ? ' is-locked' : ''}`}
              onScroll={rememberListOffset}
            >
              {view}
            </div>
            <Scrollbar />
          </Drawer.Content>
        </Dialog.Root>
      </Drawer.Root>
      <div
        ref={setFooterSlot}
        className="panel-footer-slot panel-footer-slot--dock"
        hidden={isAtLip}
      />
    </PanelFooterSlot>
  );
}
