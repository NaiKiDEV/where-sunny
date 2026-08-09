import type { LucideIcon } from 'lucide-react';

interface IconButtonProps {
  /** The lucide icon component, e.g. ChevronLeft. */
  icon: LucideIcon;
  /** Required: this button has no visible text, so it must carry an accessible name. */
  label: string;
  onClick?: () => void;
  /** Glyph size in px. Default 21. */
  size?: number;
  className?: string;
}

/**
 * Round translucent control (v2 design node ttF8a, "Icon Button") for chrome
 * that floats over the map or a hero gradient - back, favourite, share. Fixed
 * at 44x44 on every breakpoint rather than growing into the touch-target floor
 * like `.icon-chip` does: the design has one size, not a desktop/mobile pair,
 * so `.touch-target`'s breakpoint-only rule would be a no-op here.
 */
export function IconButton({ icon: Icon, label, onClick, size = 21, className }: IconButtonProps) {
  const classes = className ? `icon-button ${className}` : 'icon-button';

  return (
    <button type="button" className={classes} aria-label={label} onClick={onClick}>
      <Icon className="icon-button-glyph" size={size} strokeWidth={2} aria-hidden />
    </button>
  );
}
