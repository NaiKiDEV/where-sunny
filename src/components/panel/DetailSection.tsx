import type { LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { DisclosureRow } from '../ui/DisclosureRow';

interface DetailSectionProps {
  /** Group icon (lucide component); forwarded to DisclosureRow. */
  icon: LucideIcon;
  /** Group label, sentence case (e.g. 'Hour by hour'). */
  label: string;
  /**
   * Collapsed summary line (v2 Disclosure Row's "Preview" node) - a one-line
   * hint at what the group holds before opening it, e.g. "Sunshine +38 ·
   * clear sky +26 · wind -2". Omit when there is nothing real to summarise;
   * DisclosureRow already renders no preview at all in that case (the design
   * itself omits it on 8 of 24 instances).
   */
  preview?: string;
  /** Whether the group starts expanded. Defaults to collapsed to cut overwhelm. */
  defaultOpen?: boolean;
  children: ReactNode;
}

/**
 * One calm, collapsible group in the place detail - composes the v2
 * <DisclosureRow> (src/components/ui/DisclosureRow.tsx) for its header
 * instead of a bespoke toggle button, and mounts the body only while open so
 * the container's own reveal-group animation handles the entrance (no height
 * animation). Groups that hold already-collapsible cards read as
 * unmistakably nested via the body's indented tray in detail-section.css.
 *
 * The design (v2 node wBtrA, instances JSqiu/I09G6/etc.) hides the preview
 * and paints the icon --color-amber-text once a row is open - the preview
 * would just repeat what the now-visible body already shows, and the accent
 * icon is the row's own "currently open" cue. Both follow `isOpen` here
 * rather than being left to the caller.
 */
export function DetailSection({ icon, label, preview, defaultOpen = false, children }: DetailSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <section className="detail-section" aria-label={label}>
      <DisclosureRow
        icon={icon}
        label={label}
        preview={isOpen ? undefined : preview}
        expanded={isOpen}
        iconTone={isOpen ? 'accent' : 'default'}
        onClick={() => setIsOpen((v) => !v)}
      />
      {isOpen && <div className="detail-section-body">{children}</div>}
    </section>
  );
}
