import type { CSSProperties } from 'react';
import { scoreVar } from '../../lib/scoreColor';
import { ScoreHeadline } from './ScoreHeadline';
import { SunHourStrip } from './SunHourStrip';

interface HeroCardProps {
  kickerLeft: string;
  kickerRight: string;
  score: number;
  word?: string;
  name: string;
  sub: string;
  note?: string;
  hours?: number[];
  hourStart?: string;
  hourEnd?: string;
  hourWindow?: string;
  className?: string;
}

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
  const classes = ['score-card', 'hero-card', className].filter(Boolean).join(' ');
  const showHourStrip = Array.isArray(hours) && hours.length > 0;

  return (
    <div className={classes} style={{ '--score-tone': scoreVar(score) } as CSSProperties}>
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
