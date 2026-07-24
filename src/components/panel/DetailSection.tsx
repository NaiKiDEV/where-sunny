import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';

interface DetailSectionProps {
  /** Group icon (lucide component); rendered at 16 and coloured from CSS. */
  icon: LucideIcon;
  /** Group label, sentence case (e.g. 'Hour by hour'). */
  label: string;
  /** Whether the group starts expanded. Defaults to collapsed to cut overwhelm. */
  defaultOpen?: boolean;
  children: ReactNode;
}

/**
 * One calm, collapsible group in the place detail - the reusable accordion that
 * folds the lower-priority sections into a few expandable groups instead of a
 * wall. Header mirrors the Shape-C toggle (AirQualityNote): the whole row is the
 * button, a 16px icon + label, a chevron that rotates on open. The body mounts
 * only when open so its container reveal handles the entrance (no height
 * animation). Groups that hold already-collapsible cards read as unmistakably
 * nested via the body's indented tray in detail-section.css.
 */
export function DetailSection({ icon: Icon, label, defaultOpen = false, children }: DetailSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <section className="detail-section" aria-label={label}>
      <button
        type="button"
        className="detail-section-head"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
      >
        <span className="detail-section-title">
          <Icon size={16} strokeWidth={2} aria-hidden />
          {label}
        </span>
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden
          className={isOpen ? 'detail-section-chevron detail-section-chevron-open' : 'detail-section-chevron'}
        />
      </button>

      {isOpen && <div className="detail-section-body">{children}</div>}
    </section>
  );
}
