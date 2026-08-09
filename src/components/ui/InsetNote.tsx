import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface InsetNoteProps {
  /** The lucide glyph, e.g. MoonStar. */
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
}

/**
 * Quiet inset strip for a single contextual note - icon plus a line of copy,
 * e.g. "Clear night 23:00-03:00 · waxing crescent". Fills its container and
 * lets the text wrap, so the icon aligns to the top of the first line rather
 * than the block's vertical center - centering only reads right on one line.
 */
export function InsetNote({ icon: Icon, children, className }: InsetNoteProps) {
  const classes = className ? `inset-note ${className}` : 'inset-note';

  return (
    <div className={classes}>
      <Icon className='inset-note-icon' size={16} aria-hidden />
      <p className='inset-note-text'>{children}</p>
    </div>
  );
}
