import { SunBar } from './SunBar';

export interface SunHourStripProps {
  /** One entry per hour, in order. Length drives the bar count. */
  hours: number[];
  /** Left label, e.g. "07:00". */
  start: string;
  /** Right label, e.g. "20:00". */
  end: string;
  /** Centre accent, e.g. "clear 10:00 - 18:00". Omit when there is no clear window. */
  window?: string;
  /** Names the strip for assistive tech, since the bars are shapes. */
  ariaLabel?: string;
  className?: string;
}

/**
 * The hour-by-hour arc inside Hero Card (v2 design node v4unq, "Sun Hour
 * Strip") - a row of SunBars, bottom-anchored, under a start/window/end label
 * line. The .pen canvas draws a fixed 14 bars because it cannot map over
 * data; here the bar count follows `hours.length` so the same shape covers a
 * 14-hour daylight window or a full 24-hour day.
 *
 * The bars are one visual (a day's arc), not 14 separate facts, so only the
 * row as a whole gets an accessible name - each SunBar stays unlabelled and
 * aria-hidden, per its own default.
 */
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
