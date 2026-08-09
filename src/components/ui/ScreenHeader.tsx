import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface ScreenHeaderAction {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  ariaLabel?: string;
}

type ScreenHeaderSize = 'compact' | 'large';

interface ScreenHeaderProps {
  title: string;
  kicker?: string;
  meta?: ReactNode;
  action?: ScreenHeaderAction;
  sub?: ReactNode;
  grabber?: boolean;
  headingLevel?: 1 | 2 | 3;
  size?: ScreenHeaderSize;
  className?: string;
}

export function ScreenHeader({
  title,
  kicker,
  meta,
  action,
  sub,
  grabber = false,
  headingLevel = 2,
  size = 'compact',
  className,
}: ScreenHeaderProps) {
  const HeadingTag = `h${headingLevel}` as 'h1' | 'h2' | 'h3';
  const ActionIcon = action?.icon;
  const hasTrailing = meta != null || action != null;
  const classes = ['screen-header', size === 'large' && 'screen-header--large', className]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      {grabber && (
        <div className="screen-header-grabber-row" aria-hidden>
          <div className="screen-header-grabber" />
        </div>
      )}
      <div className="screen-header-row">
        <div className="screen-header-left">
          {kicker && <p className="screen-header-kicker">{kicker}</p>}
          <HeadingTag className="screen-header-title">{title}</HeadingTag>
        </div>
        {hasTrailing && (
          <div className="screen-header-trailing">
            {meta != null && <span className="screen-header-meta">{meta}</span>}
            {action && ActionIcon && (
              <button
                type="button"
                className="screen-header-action"
                onClick={action.onClick}
                aria-label={action.ariaLabel ?? action.label}
              >
                <ActionIcon
                  className="screen-header-action-icon"
                  size={14}
                  strokeWidth={2}
                  aria-hidden
                />
                <span className="screen-header-action-label">{action.label}</span>
              </button>
            )}
          </div>
        )}
      </div>
      {sub != null && <p className="screen-header-sub">{sub}</p>}
    </div>
  );
}
