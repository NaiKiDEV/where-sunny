import { useRef, useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { forecastHorizon, HORIZON_DAYS, horizonStatus } from '../../core/dates/horizon';
import { makeDateRange, rangeLengthDays, type DateRange } from '../../core/dates/range';
import { TIME_WINDOWS } from '../../core/scoring/window';
import { useLocalDate } from '../../hooks/useLocalDate';
import { useTravelDates } from '../../hooks/useTravelDates';
import { formatDateRangeCompact, formatNights, formatWeekendDate } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { DatePresetRow } from '../ui/DatePresetRow';
import { useEscapeKey, useFocusTrap } from './overlayHooks';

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
