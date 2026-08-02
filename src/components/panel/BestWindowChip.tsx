import type { ReactNode } from 'react';
import { CalendarCheck } from 'lucide-react';
import { bestForecastWindow } from '../../core/outlook/bestWindow';
import type { PlaceForecast } from '../../core/types';
import { dayOfMonth, shortDayLabel } from '../../lib/format';
import { scoreColor, scoreTextColor } from '../../lib/scoreColor';
import { useAppStore } from '../../state/store';

/**
 * The line itself: calendar glyph, a caller-written span, and the average in
 * the app's score colours. Shared with the cross-place ranking, which writes a
 * different span (no "best" prefix, and full dates because a ranked window can
 * cross a month) but must not drift on the badge - that is the part carrying
 * the score model.
 */
export function BestWindowLine({
  avg,
  className,
  onClick,
  children,
}: {
  avg: number;
  /** Extra class on the line; the ranking uses it to indent under the card. */
  className?: string;
  /** Makes the line a button rather than a paragraph. */
  onClick?: () => void;
  children: ReactNode;
}) {
  const content = (
    <>
      <CalendarCheck size={16} strokeWidth={2} aria-hidden />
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

/**
 * One glanceable line answering "which stretch of days is the trip": the
 * highest-scoring 2-3 day window across the full extended forecast, scored
 * with the user's comfort profile - the exact model behind the day strip and
 * outlook dots. Bonus-tier: renders nothing while the forecast loads, on
 * error, or when no window is worth recommending (suppression rules live in
 * core/outlook/bestWindow).
 */
export function BestWindowChip({
  forecast,
  onSelectDay,
}: {
  /** Full extended forecast from usePlaceForecast (null until loaded). */
  forecast: PlaceForecast | null;
  /** Called with the window's first date (YYYY-MM-DD) so a tap selects that day chip. */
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
