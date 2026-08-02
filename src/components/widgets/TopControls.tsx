import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  Compass,
  MapPin,
  Plane,
  Route,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { TIER_ORDER, TRAVEL_TIERS } from '../../core/candidates/tiers';
import { forecastHorizon, HORIZON_DAYS, horizonStatus } from '../../core/dates/horizon';
import { makeDateRange, rangeLengthDays, type DateRange } from '../../core/dates/range';
import { TIME_WINDOWS } from '../../core/scoring/window';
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
import { useEscapeKey, useFocusTrap } from './overlayHooks';
import { SelectMenu, type SelectOption } from './SelectMenu';
import { SettingsMenu } from './SettingsMenu';
import { WeatherLayerControl } from './WeatherLayerControl';

/** Tier hints come straight from each tier's search radius so they never drift. */
function tierOptions(system: UnitSystem): SelectOption<(typeof TIER_ORDER)[number]>[] {
  return TIER_ORDER.map((id) => ({
    id,
    label: TRAVEL_TIERS[id].label,
    hint: `${formatDistance(TRAVEL_TIERS[id].radiusKm, system)} radius`,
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

/** Opens the trips surface; badge shows how many stops the active trip holds. */
function TripsButton() {
  const openTrips = useAppStore((s) => s.openTrips);
  const trips = useAppStore((s) => s.trips);
  const activeTripId = useAppStore((s) => s.activeTripId);
  const count = trips.find((t) => t.id === activeTripId)?.stops.length ?? 0;
  return (
    <button type="button" className="icon-chip" aria-label="Trips" onClick={openTrips}>
      <Route size={18} strokeWidth={2} aria-hidden />
      {count > 0 && <span className="count-badge icon-chip-badge">{count}</span>}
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

/** Location menu + the action cluster (search, trips, overlay/airport, settings). */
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
        <TripsButton />
        {/* Mobile folds the overlay toggle in here; desktop floats it top-right. */}
        {mobile && <WeatherLayerControl />}
        <SettingsMenu />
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
 * The calendar chip beside them opens the From/To tray.
 *
 * Explicit is what the tray writes: a frozen span that takes the row over,
 * says how many nights it is, and carries the control that drops it. A frozen
 * fortnight and a rolling week look identical today and only diverge tomorrow,
 * so the difference is shown rather than left to be discovered.
 *
 * Both states resolve through useTravelDates, so there is still one answer
 * downstream.
 */
function DateRangeControl({ variant }: { variant: 'floating' | 'inset' }) {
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
  const stripRef = useRef<HTMLDivElement>(null);

  useEscapeKey(isOpen, () => setOpen(false));
  useFocusTrap(isOpen, trayRef);

  // A lit pill means "following this rolling window", which is exactly an unset
  // range. A frozen span that equals today's "7 days" is a different state - it
  // stops rolling tomorrow - so it lights nothing at all: the pills give way to
  // the span itself rather than one of them pretending to describe it.
  const isRolling = dateRange === null;
  const isInset = variant === 'inset';
  const note = horizonNote(range, todayIso, dates.length);

  // A phone-width strip does not show all four presets at once, so the lit one
  // can start out of sight - which reads as "nothing is selected". `nearest`
  // keeps it to the minimum scroll and does nothing when it is already visible.
  useEffect(() => {
    if (!isRolling) return;
    stripRef.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [isRolling, timeWindow]);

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
    <div className={`date-range${isRolling ? '' : ' date-range--explicit'}`}>
      {isRolling ? (
        <div
          ref={stripRef}
          className={`date-range-presets${isInset ? '' : ' date-range-presets--floating'}`}
        >
          {TIME_WINDOWS.map((shortcut) => (
            <button
              key={shortcut.id}
              type="button"
              className={`pill touch-target date-range-preset${timeWindow === shortcut.id ? ' is-active' : ''}`}
              aria-pressed={timeWindow === shortcut.id}
              onClick={() => setTimeWindow(shortcut.id)}
            >
              {shortcut.label}
            </button>
          ))}
        </div>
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
          clears the span once one is set, so the row keeps its shape. */}
      {isRolling ? (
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
      ) : (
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
 * inset (mobile, inside the drawer) - the variant only swaps surface treatment.
 * The dates take as much of the row as the tier chip's label leaves, and their
 * preset strip scrolls rather than wrapping, so the pair stays one row.
 */
export function FilterControls({ variant = 'floating' }: { variant?: 'floating' | 'inset' }) {
  const tier = useAppStore((s) => s.tier);
  const setTier = useAppStore((s) => s.setTier);
  const system = useAppStore((s) => s.unitSystem);

  return (
    <>
      <DateRangeControl variant={variant} />
      <SelectMenu
        options={tierOptions(system)}
        value={tier}
        onChange={setTier}
        ariaLabel="How far"
        Icon={Compass}
        variant={variant}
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
