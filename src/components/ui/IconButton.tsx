import type { LucideIcon } from 'lucide-react';

interface IconButtonProps {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  size?: number;
  className?: string;
}

export function IconButton({ icon: Icon, label, onClick, size = 21, className }: IconButtonProps) {
  const classes = className ? `icon-button ${className}` : 'icon-button';

  return (
    <button type="button" className={classes} aria-label={label} onClick={onClick}>
      <Icon className="icon-button-glyph" size={size} strokeWidth={2} aria-hidden />
    </button>
  );
}
