import type { LucideIcon } from 'lucide-react';

interface IconWellProps {
  icon: LucideIcon;
  /** 'accent' is --color-amber-text (default), 'muted' is --color-ink-2. */
  tone?: 'accent' | 'muted';
  /** Outer edge length in px. Default 34. */
  size?: number;
  className?: string;
}

// Glyph is 18/34 of the well in the source design (oblPe) - keep that ratio
// so a 36px instance doesn't inherit the smaller instance's fixed 18px icon.
const GLYPH_RATIO = 18 / 34;

/**
 * Square tinted swatch (v2 design node oblPe, "Icon Well") that backs a small
 * glyph inside a row or card - purely decorative, so the icon is hidden from
 * assistive tech and the caller is responsible for any accessible label.
 */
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
