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
  /** Set when no forecast can ever arrive for the picked dates - shown instead
   *  of a loading line that would otherwise never resolve. */
  note: string | null;
  /** The travel span the note is about, so it can be followed from here. */
  range: DateRange;
  onBack: () => void;
}

/** Detail-shaped placeholder while a previewed destination's forecast is fetched. */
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

// Lowest snap is a bare handle lip so the sheet can tuck fully away and hand the
// whole map to the user, while a grabbable strip stays to pull it back up. It
// must be a fraction, not a px value: vaul translates by
// `viewportHeight - snapHeight`, but .drawer-content is height:96% pinned to
// bottom:0, so its top starts 4%vh down and the visible height is really
// `(snap - 0.04) * viewportHeight`. A px lip (e.g. 32px) nets ~2px and vanishes;
// 0.08 nets ~4%vh (~the handle's height). Top snap matches the 96% height so the
// sheet bottom lands exactly on the viewport bottom when fully open - otherwise
// the last row clips off-screen.
const LIP_SNAP = 0.08;
const SNAP_POINTS = [LIP_SNAP, 0.4, 0.96];
/** Default resting/opening snap - low enough to leave the map usable underneath;
 * the user can still expand to 0.96 or collapse to the lip. */
const DEFAULT_SNAP = 0.4;
/** Top snap - the sheet is tall enough to cover the floating LocationBar
 * above the map (--z-panel sits over --z-controls in tokens.css). Explore's
 * ScreenHeader reads this to know when it must restate tier + origin itself
 * (see ResultsList's isExpanded prop). */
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
  // Local, not persisted: the ranking answers whatever span is picked right
  // now, so there is nothing worth restoring on a later visit. Kept out of the
  // store deliberately - opening a detail from the ranking must return to it,
  // which falls out of this living alongside (not inside) the store's view flags.
  const [rankingOpen, setRankingOpen] = useState(false);

  // Read-only derivation from the existing snap state - never written back,
  // so it cannot affect the drawer's own snap/lift logic below. Desktop's
  // fixed panel has no sheet to cover anything, so it is always false there.
  const isExploreExpanded = isMobile && snap === TOP_SNAP;

  // At the lip almost nothing of .drawer-scroll is visible - a hair of its
  // first row, if that - yet it stayed overflow-y: auto, so a touch landing
  // on that sliver could be captured as an inner scroll instead of a sheet
  // drag: vaul's own drag detection defers to a scrollable ancestor that
  // isn't already at its own scroll edge, and that sliver is exactly where a
  // finger reaching for the lip lands. Locking the scroller (panel.css's
  // .is-locked) only while snap is the lip hands the whole surface to vaul's
  // drag there instead - there is nothing worth scrolling in a few visible
  // pixels anyway. Same read-only shape as isExploreExpanded above.
  const isAtLip = isMobile && snap === LIP_SNAP;

  // A preview can never score when the span sits outside the forecast horizon,
  // so the loading line would sit there forever. Say why instead (§8).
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

  // A previewed destination or a selected place both open the detail view;
  // preview wins because selecting anything clears the preview in the store.
  const isDetail = previewPlace !== null || selected !== null;
  const detailKey = previewPlace?.key ?? selectedPlaceKey;

  // AppNav hides the tab dock for any non-null `selectedPlaceKey`, trusting
  // that a resolved detail is what is filling the screen - resolving the key
  // against live data is this component's job, not AppNav's. `setTier`,
  // `setTimeWindow`, `setDateRange` and `removePin` already clear the key
  // proactively, but `setComfort` and `addUserBan` do not, and a background
  // refetch can drop a place too - so a place a detail was opened for can stop
  // resolving later with nothing clearing the key. Left alone, the dock stays
  // hidden while this component falls through to the ordinary list below, and
  // the only control that clears the key lives on the detail that is no
  // longer on screen - unrecoverable short of a reload. Clearing it here the
  // moment it stops resolving keeps AppNav's cheaper check honest. Skipped
  // while a fetch is in flight so a selection is not evicted before its data
  // has even arrived.
  useEffect(() => {
    if (isLoading) return;
    if (selectedPlaceKey !== null && previewPlace === null && selected === null) {
      closeDetail();
    }
  }, [isLoading, selectedPlaceKey, previewPlace, selected, closeDetail]);

  // Opening any surface that takes over the sheet - a place detail (often by
  // tapping a map pin), a non-Explore tab, or the ranking - should lift it into
  // view when it's tucked at the lip or a low snap, and never collapse it if it
  // is already at or above the default resting snap. Switching tab clears the
  // selection, so a detailKey and a tab surface are never live together; the
  // detail can open *over* the ranking, so it is read first.
  const tabKey = tab === 'explore' ? null : tab;
  const takeoverKey = detailKey ?? tabKey ?? (rankingOpen ? 'ranking' : null);
  useEffect(() => {
    if (!takeoverKey) return;
    setSnap((current) =>
      typeof current === 'number' && current >= DEFAULT_SNAP ? current : DEFAULT_SNAP,
    );
  }, [takeoverKey]);

  // A stable id for the currently shown view. Switching it remounts the wrapper
  // below so the .reveal entrance replays on every list <-> detail <-> tab
  // <-> ranking swap (and when the detail jumps between places).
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
    // key resets the detail's active-day state when selection jumps between places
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

  // Keyed so React remounts on a view switch and the fade+rise re-plays; the
  // swapped view is the incoming content, cross-fading in over a hard cut.
  const view = (
    <div key={viewKey} className="panel-view reveal">
      {content}
    </div>
  );

  if (!isMobile) {
    return <aside className="results-panel">{view}</aside>;
  }

  // vaul traps focus even with modal={false}, which makes any overlaid text
  // input untypeable on mobile - unmount the drawer while search or the
  // banned-countries manager is open.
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
