import type { LucideIcon } from 'lucide-react';

interface LinkPillProps {
  href: string;
  label: string;
  icon?: LucideIcon;
}

export function LinkPill({ href, label, icon: Icon }: LinkPillProps) {
  return (
    <a className="link-pill" href={href} target="_blank" rel="noopener noreferrer">
      {Icon && <Icon className="link-pill-icon" size={15} strokeWidth={2} aria-hidden />}
      {label} ↗
    </a>
  );
}
