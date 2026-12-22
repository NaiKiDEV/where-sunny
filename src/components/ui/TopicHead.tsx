import type { LucideIcon } from 'lucide-react';

interface TopicHeadProps {
  icon: LucideIcon;
  title: string;
  meta?: string;
}

export function TopicHead({ icon: Icon, title, meta }: TopicHeadProps) {
  return (
    <div className="topic-head">
      <Icon className="topic-head-icon" size={16} strokeWidth={2} aria-hidden />
      <span className="topic-head-title">{title}</span>
      {meta && <span className="topic-head-meta">{meta}</span>}
    </div>
  );
}
