import type { CSSProperties } from 'react';
import { scoreVar } from '../../lib/scoreColor';

export interface SunBarProps {
  /** 0-100. Drives fill height as a fraction of the track, and the band colour. */
  score: number;
  /** Track height in px. Default 56 (the day-strip shape). */
  trackHeight?: number;
  /** Track width in px; omit to fill its container (profile and hour-bar shapes). */
  width?: number;
  /** Corner treatment. Default 'pill'. */
  radius?: 'pill' | 'sm' | 'xs';
  /** When given, the bar is exposed as role="img" with this label. Omit when
   *  adjacent text already states the score, and it renders aria-hidden. */
  label?: string;
  className?: string;
}

/** Out-of-range scores still have to draw *something* - a full or empty bar,
 *  never a broken CSS percentage. */
function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.min(100, Math.max(0, score));
}

/**
 * The bar behind 61 instances across the app - the score as a shape (fill
 * height) and a colour (score band) before it is ever read as a number. Every
 * usage shape in the design (day strip, trip/suggestion profile, hour bar)
 * is the same track-plus-fill structure at different height/width/radius, so
 * one component covers all of them.
 */
export function SunBar({
  score,
  trackHeight = 56,
  width,
  radius = 'pill',
  label,
  className,
}: SunBarProps) {
  const pct = clampScore(score);
  const trackClasses = ['sun-bar', `sun-bar--${radius}`, className].filter(Boolean).join(' ');

  return (
    <div
      className={trackClasses}
      style={{ height: trackHeight, width }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <div
        className="sun-bar-fill"
        style={{ '--sun-bar-fill': `${pct}%`, background: scoreVar(score) } as CSSProperties}
      />
    </div>
  );
}
