import { SunBar } from './SunBar';

export interface WeekDayColumnProps {
  /** Short weekday, e.g. "Sat". */
  day: string;
  /** Day-of-month, e.g. "12". */
  date: string;
  /** 0-100. Drives the bar height and colour, and is shown as a number. */
  score: number;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * The taller day column on the Best days surface (v2 design node OcaeY,
 * "Week Day Column") - weekday, a tall SunBar, the score written out, and the
 * day-of-month. Sibling of DayCell (pqWWb) in the day strip, but this one
 * spells out the score as a number instead of pairing the bar with a
 * temperature, and its track has no resting fill of its own.
 *
 * The bar is a shape, not a number - so it carries no label of its own, and
 * the score is spoken through the button's accessible name instead.
 */
export function WeekDayColumn({ day, date, score, selected, onClick, className }: WeekDayColumnProps) {
  const classes = ['week-day-column', selected && 'is-selected', className].filter(Boolean).join(' ');

  return (
    <button
      type="button"
      className={classes}
      aria-pressed={selected}
      aria-label={`${day} ${date}, sun score ${score}`}
      onClick={onClick}
    >
      <span className="week-day-column-label" aria-hidden>
        {day}
      </span>
      <SunBar score={score} trackHeight={70} radius="xs" className="week-day-column-bar" />
      <span className="week-day-column-score" aria-hidden>
        {score}
      </span>
      <span className="week-day-column-date" aria-hidden>
        {date}
      </span>
    </button>
  );
}
