import { SunBar } from './SunBar';

export interface SunHourStripProps {
  hours: number[];
  start: string;
  end: string;
  window?: string;
  ariaLabel?: string;
  className?: string;
}

export function SunHourStrip({ hours, start, end, window: hourWindow, ariaLabel, className }: SunHourStripProps) {
  const classes = ['sun-hour-strip', className].filter(Boolean).join(' ');

  return (
    <div className={classes}>
      <div
        className="sun-hour-strip-bars"
        role={ariaLabel ? 'img' : undefined}
        aria-label={ariaLabel}
        aria-hidden={ariaLabel ? undefined : true}
      >
        {hours.map((score, index) => (
          <SunBar key={index} score={score} trackHeight={30} radius="xs" className="sun-hour-strip-bar" />
        ))}
      </div>
      <div className="sun-hour-strip-labels">
        <span className="sun-hour-strip-start">{start}</span>
        {hourWindow && <span className="sun-hour-strip-window">{hourWindow}</span>}
        <span className="sun-hour-strip-end">{end}</span>
      </div>
    </div>
  );
}
