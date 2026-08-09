import type { LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { DisclosureRow } from '../ui/DisclosureRow';

interface DetailSectionProps {
  icon: LucideIcon;
  label: string;
  preview?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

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
