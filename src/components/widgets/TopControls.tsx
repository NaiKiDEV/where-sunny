import { useRef, useState } from 'react';
import { CalendarDays, ChevronDown, MapPin, Plane, Search, Sun, X } from 'lucide-react';
import { TIER_ORDER, TRAVEL_TIERS } from '../../core/candidates/tiers';
import { forecastHorizon, HORIZON_DAYS, horizonStatus } from '../../core/dates/horizon';
import { makeDateRange, rangeLengthDays, type DateRange } from '../../core/dates/range';
import { TIME_WINDOWS } from '../../core/scoring/window';
import type { TierId } from '../../core/types';
import { useLocalDate } from '../../hooks/useLocalDate';
import { useTravelDates } from '../../hooks/useTravelDates';
import {
  formatDateRangeCompact,
  formatDistance,
  formatNights,
  formatWeekendDate,
  type UnitSystem,
} from '../../lib/format';
import { useAppStore } from '../../state/store';
import { DatePresetRow } from '../ui/DatePresetRow';
import { RangeLadder, type RangeLadderStep } from '../ui/RangeLadder';
import { useEscapeKey, useFocusTrap } from './overlayHooks';
import { WeatherLayerControl } from './WeatherLayerControl';

/** Range Ladder steps (ui/RangeLadder.tsx) built from the app's own tier table -
 *  the component stays presentational and never imports tiers.ts itself. */
function tierSteps(system: UnitSystem): RangeLadderStep[] {
  return TIER_ORDER.map((id) => ({
    id,
    label: TRAVEL_TIERS[id].label,
    reach: formatDistance(TRAVEL_TIERS[id].radiusKm, system),
  }));
}

/**
 * The origin chip doubles as an action menu: it names your starting point and,
 * on tap, opens location actions. Room to grow as more actions land here.
 */
function LocationMenu() {
  const origin = useAppStore((s) => s.origin);
  const openSearch = useAppStore((s) => s.openSearch);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const [isOpen, setOpen] = useState(false);

  // The backdrop only covers pointer dismissal - Escape is the keyboard exit.
  useEscapeKey(isOpen, () => setOpen(false));

  return (
    <div className="location-menu">
      <button
        type="button"
        className="location-chip"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setOpen((v) => !v)}
      >
        <Sun className="location-chip-icon" size={16} strokeWidth={2.2} aria-hidden />
        <span className="location-chip-label">{origin?.label ?? 'Set location'}</span>
        <ChevronDown className="location-chip-caret" size={15} aria-hidden />
      </button>
      {isOpen && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="menu-popover" role="menu" aria-label="Location actions">
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                selectPlace('home');
                setOpen(false);
              }}
            >
              <span className="menu-item-icon" aria-hidden>
                <Sun size={18} strokeWidth={2} />
              </span>
              <span className="menu-item-text">
                <span className="menu-item-label">My location's forecast</span>
                <span className="menu-item-hint">Full sun breakdown where you are</span>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                openSearch('origin');
                setOpen(false);
              }}
            >
              <span className="menu-item-icon" aria-hidden>
                <MapPin size={18} strokeWidth={2} />
              </span>
              <span className="menu-item-text">
                <span className="menu-item-label">Change starting point</span>
                <span className="menu-item-hint">Search for a different location</span>
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Opens search in explore mode - tap a result to preview its full forecast. */
function DestinationSearchButton() {
  const openSearch = useAppStore((s) => s.openSearch);
  return (
    <button
      type="button"
      className="icon-chip"
      aria-label="Search a destination"
      onClick={() => openSearch('explore')}
    >
      <Search size={18} strokeWidth={2} aria-hidden />
    </button>
  );
}

/** Opens search straight into airport lookup - the quick path when you know the code. */
function AirportSearchButton() {
  const openSearch = useAppStore((s) => s.openSearch);
  return (
    <button
      type="button"
      className="icon-chip"
      aria-label="Find an airport"
      onClick={() => openSearch('airport')}
    >
      <Plane size={18} strokeWidth={2} aria-hidden />
    </button>
  );
}

interface LocationBarProps {
  isFetching: boolean;
  /**
   * Mobile layout: a single row where the location chip flexes and truncates
   * under pressure while the icons keep their natural size beside it. The
   * overlay toggle folds in here rather than floating in the corner (where it
   * overlapped these icons), and the airport shortcut collapses into the search
   * dialog's Airports tab to keep the row uncrowded. One flex container owns it
   * all, so nothing can overlap.
   */
  mobile?: boolean;
}

/**
 * Location menu + the action cluster (search, airport, overlay). Trips and
 * Settings used to float here too, but AppNav's bottom tab bar (Explore /
 * Trips / Watching / You) now covers both, so the two icon chips are gone
 * rather than duplicating navigation the tab bar already owns.
 */
export function LocationBar({ isFetching, mobile = false }: LocationBarProps) {
  return (
    <div className={`top-controls-row${mobile ? ' top-controls-mobile' : ''}`}>
      <LocationMenu />
      {/* Sits beside the location chip so it stays put when the cluster is
          pushed to the far right on desktop (rather than trailing the icons). */}
      {isFetching && <span className="fetch-hint">Updating…</span>}
      <div className="control-cluster">
        <DestinationSearchButton />
        {/* Desktop has room for the dedicated airport shortcut; on mobile it
            lives inside the search dialog's Airports tab instead. */}
        {!mobile && <AirportSearchButton />}
        {/* Mobile folds the overlay toggle in here; desktop floats it top-right. */}
        {mobile && <WeatherLayerControl />}
      </div>
    </div>
  );
}

/**
 * Room the tray needs below its trigger before it stops flipping above it.
 * Sized for what the tray now holds - a title, the two fields, and at most one
 * note line - since the presets moved out of it onto the row.
 */
const DATE_TRAY_HEIGHT = 240;

/**
 * One line of honest hedging when the span reaches outside what a forecast can
 * cover. Null while it is fully covered - the fields and the results already
 * say so, and a permanent status line would just be noise.
 */
function horizonNote(range: DateRange, todayIso: string, coveredDays: number): string | null {
  const status = horizonStatus(range, todayIso);
  if (status === 'within') return null;
  const horizon = forecastHorizon(todayIso);
  const horizonEnd = formatWeekendDate(horizon.end);
  if (status === 'past') return 'These dates have passed · nothing left to forecast.';
  if (status === 'beyond') {
    return `Forecasts reach ${HORIZON_DAYS} days ahead, to ${horizonEnd} · these dates are past that.`;
  }
  if (range.end > horizon.end) {
    const total = rangeLengthDays(range);
    return `Forecasts reach ${horizonEnd} · ranking on the first ${coveredDays} of your ${total} days.`;
  }
  const noun = coveredDays === 1 ? 'day' : 'days';
  return `These dates have started · ranking on the ${coveredDays} ${noun} still ahead.`;
}

/**
 * When you are going, as a real date span, in two states that look different on
 * purpose.
 *
 * Rolling (the default) is the preset row: one visible tap each, and each one
 * leaves the range unset, so "7 days" still means the next seven days tomorrow.
 * The calendar chip opens the From/To tray.
 *
 * Explicit is what the tray writes: a frozen span that takes the row over,
 * says how many nights it is, and carries the control that drops it. A frozen
 * fortnight and a rolling week look identical today and only diverge tomorrow,
 * so the difference is shown rather than left to be discovered.
 *
 * Both states resolve through useTravelDates, so there is still one answer
 * downstream.
 */
/**
 * Exported for the trip-suggestions surface, which needs the same travel-dates
 * control on a solid panel. It reads and writes the one global `dateRange`
 * deliberately: the span you are planning for is a single app-wide fact, and a
 * second private copy inside the solver would let the two disagree.
 */
export function DateRangeControl({
  variant,
  exactDates = true,
}: {
  variant: 'floating' | 'inset';
  /**
   * Whether to offer the exact-date tray alongside the rolling presets. The
   * explore drawer opts out: the tray was never drawn for v2, and its trigger
   * lands as a lone icon on a row of its own under the wrapped preset and
   * reach rows. Turning it off hides only the way *in* to a custom span - the
   * clear control still appears whenever one is somehow already set (set on
   * desktop, then persisted into a phone session), so no surface can strand a
   * frozen range it cannot undo.
   */
  exactDates?: boolean;
}) {
  const timeWindow = useAppStore((s) => s.timeWindow);
  const dateRange = useAppStore((s) => s.dateRange);
  const setDateRange = useAppStore((s) => s.setDateRange);
  const setTimeWindow = useAppStore((s) => s.setTimeWindow);
  const clearDateRange = useAppStore((s) => s.clearDateRange);
  const { range, dates } = useTravelDates(timeWindow);
  const todayIso = useLocalDate();

  const [isOpen, setOpen] = useState(false);
  const [isFlipped, setFlipped] = useState(false);
  // Native date inputs report '' for a half-typed value, and a controlled input
  // fed the old value back on every keystroke is untypeable. The fields hold a
  // draft; only a complete, valid pair reaches the store.
  const [draft, setDraft] = useState(range);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);

  useEscapeKey(isOpen, () => setOpen(false));
  useFocusTrap(isOpen, trayRef);

  // A lit pill means "following this rolling window", which is exactly an unset
  // range. A frozen span that equals today's "7 days" is a different state - it
  // stops rolling tomorrow - so it lights nothing at all: the pills give way to
  // the span itself rather than one of them pretending to describe it.
  const isRolling = dateRange === null;
  const isInset = variant === 'inset';
  const note = horizonNote(range, todayIso, dates.length);

  const toggle = () => {
    if (!isOpen) {
      setDraft(range);
      // In the drawer header the trigger rides the sheet, so it can sit
      // anywhere from just under the status bar to three quarters down the
      // screen. Pick the side with room rather than always dropping off the
      // bottom.
      const rect = triggerRef.current?.getBoundingClientRect();
      setFlipped(rect !== undefined && rect.bottom > window.innerHeight - DATE_TRAY_HEIGHT);
    }
    setOpen(!isOpen);
  };

  const commit = (next: DateRange) => {
    setDraft(next);
    const normalized = makeDateRange(next.start, next.end);
    if (normalized) setDateRange(normalized);
  };

  const spanLabel = `${formatDateRangeCompact(range)} · ${formatNights(range)}`;
  const trailingChip = `icon-chip touch-target${isInset ? ' date-range-chip--inset' : ''}`;

  return (
    <div className="date-range">
      {isRolling ? (
        <DatePresetRow
          presets={TIME_WINDOWS}
          value={timeWindow}
          onChange={setTimeWindow}
          ariaLabel="Travel window"
        />
      ) : (
        <button
          type="button"
          ref={triggerRef}
          className={`select-chip touch-target date-range-span${isInset ? ' select-chip--inset' : ''}`}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-label={`Travel dates: ${spanLabel}`}
          onClick={toggle}
        >
          <CalendarDays className="select-chip-icon" size={16} strokeWidth={2.2} aria-hidden />
          <span className="select-chip-value">{spanLabel}</span>
        </button>
      )}
      {/* One slot, two jobs: it opens the tray while a preset is rolling and
          clears the span once one is set, so the row keeps its shape. Only the
          first job is optional - see `exactDates`. */}
      {isRolling && exactDates && (
        <button
          type="button"
          ref={triggerRef}
          className={trailingChip}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-label="Pick exact travel dates"
          onClick={toggle}
        >
          <CalendarDays size={18} strokeWidth={2} aria-hidden />
        </button>
      )}
      {!isRolling && (
        <button
          type="button"
          className={trailingChip}
          aria-label="Clear these dates and follow the preset"
          onClick={clearDateRange}
        >
          <X size={18} strokeWidth={2} aria-hidden />
        </button>
      )}
      {isOpen && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div
            className={`menu-popover date-range-popover${isFlipped ? ' date-range-popover--up' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label="Travel dates"
            ref={trayRef}
          >
            <p className="menu-popover-title">Travel dates</p>
            <div className="date-range-fields">
              <label className="date-range-field">
                <span className="date-range-label">From</span>
                <input
                  type="date"
                  className="touch-target"
                  value={draft.start}
                  min={todayIso}
                  onChange={(e) => {
                    const start = e.target.value;
                    // Dragging the start past the end pushes the end along
                    // rather than silently swapping the two ends over.
                    const end = start && start > draft.end ? start : draft.end;
                    commit({ start, end });
                  }}
                />
              </label>
              <label className="date-range-field">
                <span className="date-range-label">To</span>
                <input
                  type="date"
                  className="touch-target"
                  value={draft.end}
                  min={draft.start || todayIso}
                  onChange={(e) => {
                    const end = e.target.value;
                    const start = end && end < draft.start ? end : draft.start;
                    commit({ start, end });
                  }}
                />
              </label>
            </div>
            {note && <p className="date-range-note">{note}</p>}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Travel dates + how-far filters. Reused floating (desktop, over the map) and
 * inset (mobile, inside the drawer) - the variant swaps the frozen-span
 * trigger and trailing icon-chip's surface treatment (see date-range.css).
 * The rolling preset row (ui/DatePresetRow.tsx) has no floating/inset split
 * of its own, same as the Range Ladder (ui/RangeLadder.tsx): both already
 * carry a solid Chip/step fill, so the same markup reads the same hovering
 * over the map or flush inside the drawer. (The v2 design only ever shows
 * the preset row inside a mobile sheet, never floating over a map, so the
 * floating desktop look is inherited from Chip's surface-only styling rather
 * than a considered call - the same open gap as the Range Ladder's own
 * "needs a wide-viewport look" note in V2-MIGRATION-STATE §4b.) widgets.css
 * only trims the Range Ladder's width in the floating row so it shares space
 * with the date control instead of claiming the whole row.
 */
export function FilterControls({
  variant = 'floating',
  exactDates,
}: {
  variant?: 'floating' | 'inset';
  /** Forwarded to DateRangeControl - see its own docs for why a surface opts out. */
  exactDates?: boolean;
}) {
  const tier = useAppStore((s) => s.tier);
  const setTier = useAppStore((s) => s.setTier);
  const system = useAppStore((s) => s.unitSystem);

  return (
    <>
      <DateRangeControl variant={variant} exactDates={exactDates} />
      <RangeLadder
        steps={tierSteps(system)}
        value={tier}
        onChange={(id) => setTier(id as TierId)}
        ariaLabel="How far"
      />
    </>
  );
}

/** Desktop control cluster floating over the map. */
export function TopControls({ isFetching }: { isFetching: boolean }) {
  return (
    <header className="top-controls">
      <LocationBar isFetching={isFetching} />
      <div className="top-controls-row top-controls-scroll">
        <FilterControls />
      </div>
    </header>
  );
}
