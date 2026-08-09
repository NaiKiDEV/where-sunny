import type { ReactNode } from 'react';
import { Sunrise } from 'lucide-react';
import { bestForecastWindow } from '../../core/outlook/bestWindow';
import type { PlaceForecast } from '../../core/types';
import { dayOfMonth, shortDayLabel } from '../../lib/format';
import { scoreColor, scoreTextColor } from '../../lib/scoreColor';
import { useAppStore } from '../../state/store';


export function BestWindowLine({
  avg,
  className,
  onClick,
  children,
}: {
  avg: number;
  
  className?: string;
  
  onClick?: () => void;
  children: ReactNode;
}) {
  const content = (
    <>
      <Sunrise size={17} strokeWidth={2} aria-hidden />
      <span className="best-window-text">
        {children} · avg{' '}
        <span
          className="best-window-avg"
          style={{ background: scoreColor(avg), color: scoreTextColor(avg) }}
        >
          {avg}
        </span>
      </span>
    </>
  );
  const classes = `best-window${className ? ` ${className}` : ''}`;

  if (!onClick) return <p className={classes}>{content}</p>;
  return (
    <button type="button" className={classes} onClick={onClick}>
      {content}
    </button>
  );
}


export function BestWindowChip({
  forecast,
  onSelectDay,
}: {
  
  forecast: PlaceForecast | null;
  
  onSelectDay?: (date: string) => void;
}) {
  const comfort = useAppStore((s) => s.comfort);
  const best = forecast ? bestForecastWindow(forecast.days, comfort) : null;
  if (!best) return null;

  return (
    <BestWindowLine
      avg={Math.round(best.avgScore)}
      onClick={onSelectDay ? () => onSelectDay(best.startDate) : undefined}
    >
      Best {best.length}-day window: {shortDayLabel(best.startDate)} {dayOfMonth(best.startDate)} -{' '}
      {shortDayLabel(best.endDate)} {dayOfMonth(best.endDate)}
    </BestWindowLine>
  );
}
