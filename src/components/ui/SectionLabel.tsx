import type { ReactNode } from 'react';

interface SectionLabelProps {
  /** The section name. Upper-cased by CSS - pass it in natural case. */
  text: string;
  /** Optional right-aligned count or qualifier. Rendered as given. */
  meta?: ReactNode;
  className?: string;
}

/**
 * Micro-heading for a list section, with an optional trailing count or
 * qualifier (v2 design node dfqHv, "Section Label"). A plain div rather than
 * a heading element: instances sit at mixed outline depths across the app, so
 * guessing one <h*> level would risk a wrong document outline everywhere else.
 */
export function SectionLabel({ text, meta, className }: SectionLabelProps) {
  const classes = className ? `section-label ${className}` : 'section-label';

  return (
    <div className={classes}>
      <span className="section-label-text">{text}</span>
      {meta != null && <span className="section-label-meta">{meta}</span>}
    </div>
  );
}
