import { SunBar } from './SunBar';

export interface WeekDayColumnProps {
  day: string;
  date: string;
  score: number;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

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
