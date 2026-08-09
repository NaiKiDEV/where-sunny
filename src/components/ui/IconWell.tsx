import type { LucideIcon } from 'lucide-react';

interface IconWellProps {
  icon: LucideIcon;
  tone?: 'accent' | 'muted';
  size?: number;
  className?: string;
}

const GLYPH_RATIO = 18 / 34;

export function IconWell({ icon: Icon, tone = 'accent', size = 34, className }: IconWellProps) {
  const classes = className ? `icon-well ${className}` : 'icon-well';
  const glyphSize = Math.round(size * GLYPH_RATIO);

  return (
    <div
      className={classes}
      data-tone={tone}
      style={{ width: size, height: size }}
    >
      <Icon className="icon-well-glyph" size={glyphSize} strokeWidth={2} aria-hidden />
    </div>
  );
}
