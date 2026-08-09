import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface ScreenHeaderAction {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  /** Accessible name, when the visible label alone would be ambiguous out of
   *  visual context (e.g. a bare "Add"). Falls back to `label`. */
  ariaLabel?: string;
}

/** Visual title tier - deliberately separate from `headingLevel`, which stays
 *  a purely semantic/document-outline concern (see `headingLevel` below). */
type ScreenHeaderSize = 'compact' | 'large';

interface ScreenHeaderProps {
  title: string;
  /** Upper-case context line above the title. CSS handles the case transform. */
  kicker?: string;
  /** Short right-aligned count, e.g. "42 places". */
  meta?: ReactNode;
  /** Pill button at the right of the header row. */
  action?: ScreenHeaderAction;
  /** Explanatory paragraph under the header. Rare - 2 of 9 instances. */
  sub?: ReactNode;
  /** Drag handle, for drawer surfaces only. */
  grabber?: boolean;
  /** Heading level, so each screen keeps a correct document outline. Default 2. */
  headingLevel?: 1 | 2 | 3;
  /**
   * Title size tier (design node u6MFh's "Header Title"). 'compact' (default,
   * 22px) is every in-sheet "Sheet Head" instance, left unoverridden in the
   * design. 'large' (34px) is reserved for the two full-screen landings -
   * Best days and Watching - whose light AND dark instances all four
   * independently override this node to 34px.
   */
  size?: ScreenHeaderSize;
  className?: string;
}

/**
 * Opening header for a v2 screen (design node u6MFh, "Screen Header") - kicker
 * + title on the left, an optional meta/action pair on the right, an optional
 * sub paragraph below, and an optional drag-handle grabber above for drawer
 * surfaces. 9 instances disagree on every slot except the title, so every slot
 * but that one is opt-in.
 */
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
  // JSX only treats a capitalised identifier as a component/tag reference;
  // a lowercase one renders as the literal string "HeadingTag".
  const HeadingTag = `h${headingLevel}` as 'h1' | 'h2' | 'h3';
  const ActionIcon = action?.icon;
  // The design disables "Header Trailing" whenever neither child has content
  // (2 of 9 instances) rather than leaving an empty flex gap on the row.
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
