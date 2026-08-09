import type { LucideIcon } from 'lucide-react';
import { ChevronRight, ChevronUp } from 'lucide-react';
import type { ReactNode } from 'react';

interface DetailFactRowProps {
  icon: LucideIcon;
  /** Mixed-case micro-label ("Sea", "Air quality") - the design deliberately
   * does not uppercase these, unlike every other caps label in the app. */
  label: string;
  value: ReactNode;
  /** Drives the chevron direction and aria-expanded. Only meaningful with onClick. */
  expanded?: boolean;
  /** Omit to render a plain, non-interactive row (AnomalyNote, CalendarNote). */
  onClick?: () => void;
  /**
   * Renders `value` as a block under the label instead of a single text line,
   * for the one row (Local calendar) whose value is a list. Non-interactive:
   * the wrappers become divs, which a `<button>` may not legally contain.
   */
  stacked?: boolean;
  className?: string;
}

/**
 * Flat icon/key-value row shared by the "Sea, air & sky" facts (v2 design node
 * RXuIR > rKeYC, "Sea Body") - one shape for Sea, Air quality, Against the
 * average, and Local calendar. Rows are plain by default; passing `onClick`
 * turns the row into the same tappable-header idiom as DisclosureRow (chevron,
 * aria-expanded) for the two facts that keep an expandable detail body.
 */
export function DetailFactRow({
  icon: Icon,
  label,
  value,
  expanded,
  onClick,
  stacked,
  className,
}: DetailFactRowProps) {
  const icon = <Icon className="fact-row-icon" size={17} strokeWidth={2} aria-hidden />;

  if (stacked) {
    const classes = ['fact-row', 'is-stacked', className].filter(Boolean).join(' ');
    return (
      <div className={classes}>
        {icon}
        <div className="fact-row-body">
          <span className="fact-row-key">{label}</span>
          {value}
        </div>
      </div>
    );
  }

  const body = (
    <>
      {icon}
      <span className="fact-row-body">
        <span className="fact-row-key">{label}</span>
        <span className="fact-row-value">{value}</span>
      </span>
    </>
  );

  if (!onClick) {
    const classes = ['fact-row', className].filter(Boolean).join(' ');
    return <div className={classes}>{body}</div>;
  }

  const classes = ['fact-row', 'is-expandable', 'touch-target', className]
    .filter(Boolean)
    .join(' ');
  // The design swaps the chevron artwork rather than rotating one glyph, so an
  // unset `expanded` reads as the collapsed state - same idiom as DisclosureRow.
  const Chevron = expanded ? ChevronUp : ChevronRight;

  return (
    <button type="button" className={classes} aria-expanded={expanded} onClick={onClick}>
      {body}
      <Chevron className="fact-row-chevron" size={18} strokeWidth={2} aria-hidden />
    </button>
  );
}
