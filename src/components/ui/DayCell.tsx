import { forwardRef } from 'react';
import { SunBar } from './SunBar';

export interface DayCellProps {
  day: string;
  score: number;
  temp: string;
  selected?: boolean;
  onClick?: () => void;
  tabIndex?: number;
  className?: string;
  isInWindow?: boolean;
  disabled?: boolean;
  role?: 'tab';
  ariaLabel?: string;
}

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
