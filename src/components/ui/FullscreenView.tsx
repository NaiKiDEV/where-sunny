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
      <div className="fullscreen-view-scroll">
        {/* reveal-group staggers the blocks in as the screen lands
            (ANIMATION-LANGUAGE §3) - the container owns the entrance so no
            section has to animate itself. */}
        <div className="fullscreen-view-content reveal-group">{children}</div>
      </div>
    </section>
  );
}
