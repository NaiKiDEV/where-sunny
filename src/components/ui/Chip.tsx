import type { LucideIcon } from 'lucide-react';

interface ChipProps {
  label: string;
  /** Optional leading glyph - the design reserves a gap for one. */
  icon?: LucideIcon;
  /** Selected chips invert to the amber fill with on-amber ink at weight 600. */
  selected?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * Toggle chip for the date-preset row (v2 design node veNLO, "Chip"). Every
 * instance overrides the definition's 9px padding to 11px/14px, so that pair
 * - not the bare node - is the real geometry (see chip.css).
 *
 * Rendered as a toggle button rather than a plain button: these sit in a
 * date-preset row where `selected` is the honest, assistive-tech-visible state.
 */
export function Chip({ label, icon: Icon, selected, onClick, className }: ChipProps) {
  const classes = ['chip', 'touch-target', selected && 'is-selected', className]
    .filter(Boolean)
    .join(' ');

  return (
    <button type="button" className={classes} aria-pressed={selected} onClick={onClick}>
      {Icon && <Icon className="chip-icon" size={16} strokeWidth={2.2} aria-hidden />}
      <span className="chip-label">{label}</span>
    </button>
  );
}
