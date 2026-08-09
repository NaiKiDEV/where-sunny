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

function tierSteps(system: UnitSystem): RangeLadderStep[] {
  return TIER_ORDER.map((id) => ({
    id,
    label: TRAVEL_TIERS[id].label,
    reach: formatDistance(TRAVEL_TIERS[id].radiusKm, system),
  }));
}

function LocationMenu() {
  const origin = useAppStore((s) => s.origin);
  const openSearch = useAppStore((s) => s.openSearch);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const [isOpen, setOpen] = useState(false);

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
  mobile?: boolean;
}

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

const DATE_TRAY_HEIGHT = 240;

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

export function DateRangeControl({
  variant,
  exactDates = true,
}: {
  variant: 'floating' | 'inset';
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
  const [draft, setDraft] = useState(range);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);

  useEscapeKey(isOpen, () => setOpen(false));
  useFocusTrap(isOpen, trayRef);

  const isRolling = dateRange === null;
  const isInset = variant === 'inset';
  const note = horizonNote(range, todayIso, dates.length);

  const toggle = () => {
    if (!isOpen) {
      setDraft(range);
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

export function FilterControls({
  variant = 'floating',
  exactDates,
}: {
  variant?: 'floating' | 'inset';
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
