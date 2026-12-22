import { Scrollbar } from './Scrollbar';
import type { ReactNode } from 'react';

interface FullscreenViewProps {
  ariaLabel: string;
  docked?: boolean;
  className?: string;
  children: ReactNode;
}

export function FullscreenView({
  ariaLabel,
  docked = false,
  className,
  children,
}: FullscreenViewProps) {
  const classes = ['fullscreen-view', docked && 'fullscreen-view--docked', className]
    .filter(Boolean)
    .join(' ');

  return (
    <section className={classes} aria-label={ariaLabel}>
      <div className="sticky-edge" aria-hidden />
      <div className="fullscreen-view-scroll">
        <div className="fullscreen-view-content reveal-group">{children}</div>
      </div>
      <Scrollbar />
    </section>
  );
}
