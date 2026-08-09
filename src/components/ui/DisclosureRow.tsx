import type { LucideIcon } from 'lucide-react';
import { ChevronRight, ChevronUp } from 'lucide-react';

interface DisclosureRowProps {
  icon: LucideIcon;
  label: string;
  /** Collapsed summary line. Omitted on 8 of 24 instances. */
  preview?: string;
  /** Drives the chevron direction and aria-expanded. */
  expanded?: boolean;
  onClick?: () => void;
  /** 'accent' paints the icon --color-amber-text, for rows the design highlights. */
  iconTone?: 'default' | 'accent';
  className?: string;
}

/**
 * Tappable header row for an expandable detail section (v2 design node wBtrA,
 * "Disclosure Row") - icon, label/preview stack, chevron. The whole row is the
 * toggle button (DESIGN-LANGUAGE Shape C), so `DetailSection` renders its
 * expand/collapse state through this rather than wrapping it in another button.
 */
export function DisclosureRow({
  icon: Icon,
  label,
  preview,
  expanded,
  onClick,
  iconTone = 'default',
  className,
}: DisclosureRowProps) {
  const classes = ['disclosure-row', 'touch-target', className].filter(Boolean).join(' ');
  const iconClasses =
    iconTone === 'accent' ? 'disclosure-row-icon is-accent' : 'disclosure-row-icon';
  // The design swaps the chevron artwork rather than rotating one glyph, so an
  // unset `expanded` (no disclosure state yet) reads as the collapsed glyph.
  const Chevron = expanded ? ChevronUp : ChevronRight;

  return (
    <button type="button" className={classes} aria-expanded={expanded} onClick={onClick}>
      <Icon className={iconClasses} size={19} strokeWidth={2} aria-hidden />
      <span className="disclosure-row-body">
        <span className="disclosure-row-label">{label}</span>
        {preview && <span className="disclosure-row-preview">{preview}</span>}
      </span>
      <Chevron className="disclosure-row-chevron" size={18} strokeWidth={2} aria-hidden />
    </button>
  );
}
