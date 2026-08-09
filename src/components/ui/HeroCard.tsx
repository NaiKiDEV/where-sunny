import { ScoreHeadline } from './ScoreHeadline';
import { SunHourStrip } from './SunHourStrip';

interface HeroCardProps {
  /** Upper-case context, left of the kicker row. Rendered uppercase by CSS - pass natural case. */
  kickerLeft: string;
  /** Upper-case context, right of the kicker row. Rendered uppercase by CSS - pass natural case. */
  kickerRight: string;
  /** Forwarded to ScoreHeadline. */
  score: number;
  word?: string;
  name: string;
  sub: string;
  note?: string;
  /** Hourly scores. Omit entirely to hide the strip - absent on 5 of 9 design instances. */
  hours?: number[];
  hourStart?: string;
  hourEnd?: string;
  hourWindow?: string;
  className?: string;
}

/**
 * Top-of-screen summary card (v2 design node E7YOeT, "Hero Card"). Composes
 * `ScoreHeadline` with a kicker row above it and an optional `SunHourStrip`
 * below - the strip is disabled in 5 of 9 design instances, so it only
 * renders when the caller actually has hourly data.
 */
export function HeroCard({
  kickerLeft,
  kickerRight,
  score,
  word,
  name,
  sub,
  note,
  hours,
  hourStart,
  hourEnd,
  hourWindow,
  className,
}: HeroCardProps) {
  const classes = ['hero-card', className].filter(Boolean).join(' ');
  const showHourStrip = Array.isArray(hours) && hours.length > 0;

  return (
    <div className={classes}>
      <div className="hero-card-kicker">
        <span className="hero-card-kicker-left">{kickerLeft}</span>
        <span className="hero-card-kicker-right">{kickerRight}</span>
      </div>
      <div className="hero-card-content">
        <ScoreHeadline score={score} word={word} name={name} sub={sub} note={note} />
        {showHourStrip && (
          <SunHourStrip
            hours={hours as number[]}
            start={hourStart ?? ''}
            end={hourEnd ?? ''}
            window={hourWindow}
          />
        )}
      </div>
    </div>
  );
}
