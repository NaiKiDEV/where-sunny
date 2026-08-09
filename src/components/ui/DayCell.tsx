import { forwardRef } from 'react';
import { SunBar } from './SunBar';

export interface DayCellProps {
  /** Short weekday, e.g. "Sat". */
  day: string;
  /** 0-100, drives the nested SunBar. */
  score: number;
  /** Formatted temperature, e.g. "28°". Already unit-converted by the caller. */
  temp: string;
  selected?: boolean;
  onClick?: () => void;
  /** The day strip owns a roving tabindex, so it must be able to set this. */
  tabIndex?: number;
  className?: string;
  /**
   * Inside the caller's chosen date range - a full-opacity highlight against
   * the dimmer resting cells (the place-detail day strip's "your window" cue).
   * Purely visual; carries no ARIA state of its own.
   */
  isInWindow?: boolean;
  /**
   * Informational only: no click fires, the cell drops out of any tab order,
   * and the resting style turns dashed/muted. For data that cannot drive
   * whatever the rest of the surface shows for "the selected day" - e.g. the
   * place-detail day strip's days 8-16, which have a score but no hourly,
   * sea, air or consensus data behind them. A disabled `<button>` keeps the
   * accessible name available to assistive tech while making the no-op
   * state unmistakable at rest, not just on hover.
   */
  disabled?: boolean;
  /**
   * Render as a tab (`role="tab"` + `aria-selected`) instead of a plain
   * toggle button (`aria-pressed`). Set this only from a parent that itself
   * owns `role="tablist"` and the full roving-tabindex/arrow-key contract
   * (DESIGN-LANGUAGE §7.1) - a tab with no tablist parent is a broken
   * promise, not a lighter-weight decoration. Omit for a standalone toggle
   * cell (e.g. a non-tablist day picker).
   */
  role?: 'tab';
  /**
   * Full accessible-name override, for a caller with more to say than "day,
   * score, temp" (weather, calendar date, confidence). Omit to use the
   * default composed name.
   */
  ariaLabel?: string;
}

/**
 * One column of the day strip (v2 design node pqWWb, "Day Cell") - weekday
 * label, a default-shape SunBar, temperature. Roving tabindex and key
 * handling belong to the strip that renders these, not to the cell itself;
 * this component only forwards the ref the strip needs to move focus.
 *
 * The bar is a shape, not a number - so it carries no label of its own, and
 * the score is spoken through the button's accessible name instead.
 */
export const DayCell = forwardRef<HTMLButtonElement, DayCellProps>(function DayCell(
  { day, score, temp, selected, onClick, tabIndex, className, isInWindow, disabled, role, ariaLabel },
  ref,
) {
  const isTab = role === 'tab';
  const classes = [
    'day-cell',
    selected && 'is-selected',
    isInWindow && 'is-window',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={ref}
      type="button"
      role={role}
      className={classes}
      aria-pressed={isTab ? undefined : selected}
      aria-selected={isTab ? !!selected : undefined}
      aria-label={ariaLabel ?? `${day}, sun score ${score}, ${temp}`}
      tabIndex={disabled ? undefined : tabIndex}
      disabled={disabled}
      onClick={disabled ? undefined : onClick}
    >
      <span className="day-cell-label" aria-hidden>
        {day}
      </span>
      <SunBar score={score} className="day-cell-bar" />
      <span className="day-cell-temp" aria-hidden>
        {temp}
      </span>
    </button>
  );
});
