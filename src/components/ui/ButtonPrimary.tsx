import type { LucideIcon } from 'lucide-react';

interface ButtonPrimaryProps {
  /** The lucide icon component, e.g. Plus. Every instance carries one - decorative only. */
  icon: LucideIcon;
  /** Rendered text; this is the button's accessible name (the icon is aria-hidden). */
  label: string;
  onClick?: () => void;
  /** Stretches to the container width. Off by default - most instances size to content. */
  fullWidth?: boolean;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}

/**
 * Large one-per-screen CTA (v2 design node fqTrs, "Button Primary") - icon
 * plus label on the flat amber fill. `.button-primary` is the same class the
 * welcome overlay's plain-text buttons already use, so this component and
 * those call sites share one rule in global.css rather than forking a v2
 * variant alongside it.
 */
export function ButtonPrimary({
  icon: Icon,
  label,
  onClick,
  fullWidth,
  disabled,
  type = 'button',
  className,
}: ButtonPrimaryProps) {
  const classes = ['button-primary', fullWidth && 'button-primary--full', className]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} onClick={onClick} disabled={disabled}>
      <Icon size={18} strokeWidth={2} aria-hidden />
      <span>{label}</span>
    </button>
  );
}
