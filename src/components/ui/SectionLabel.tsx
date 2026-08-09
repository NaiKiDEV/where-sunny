import type { ReactNode } from 'react';

interface SectionLabelAction {
  /** Short verb, e.g. "Clear". Upper-cased by CSS - pass it in natural case. */
  label: string;
  onClick: () => void;
}

interface SectionLabelProps {
  /** The section name. Upper-cased by CSS - pass it in natural case. */
  text: string;
  /** Optional right-aligned count or qualifier. Rendered as given. */
  meta?: ReactNode;
  /**
   * Optional right-aligned control instead of static meta - the design's
   * "RECENT / CLEAR" row (node wWVK5) puts an action in the same slot the count
   * usually occupies. Ignored when `meta` is also given, since only one thing
   * fits there.
   */
  action?: SectionLabelAction;
  className?: string;
}

/**
 * Micro-heading for a list section, with an optional trailing count, qualifier,
 * or action (v2 design node dfqHv, "Section Label"). A plain div rather than
 * a heading element: instances sit at mixed outline depths across the app, so
 * guessing one <h*> level would risk a wrong document outline everywhere else.
 */
export function SectionLabel({ text, meta, action, className }: SectionLabelProps) {
  const classes = className ? `section-label ${className}` : 'section-label';

  return (
    <div className={classes}>
      <span className="section-label-text">{text}</span>
      {meta != null ? (
        <span className="section-label-meta">{meta}</span>
      ) : (
        action && (
          <button type="button" className="section-label-action" onClick={action.onClick}>
            {action.label}
          </button>
        )
      )}
    </div>
  );
}
