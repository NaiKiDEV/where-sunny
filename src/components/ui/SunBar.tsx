import type { CSSProperties } from 'react';
import { scoreVar } from '../../lib/scoreColor';

export interface SunBarProps {
  score: number;
  trackHeight?: number;
  width?: number;
  radius?: 'pill' | 'sm' | 'xs';
  label?: string;
  className?: string;
}

function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.min(100, Math.max(0, score));
}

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
