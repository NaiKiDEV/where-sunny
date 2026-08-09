import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconWell } from './IconWell';

interface PlaceFeatureRowProps {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  className?: string;
}

export function PlaceFeatureRow({ icon, title, description, className }: PlaceFeatureRowProps) {
  const classes = className ? `place-feature-row ${className}` : 'place-feature-row';

  return (
    <div className={classes}>
      <IconWell icon={icon} />
      <div className="place-feature-row-body">
        <span className="place-feature-row-title">{title}</span>
        <span className="place-feature-row-desc">{description}</span>
      </div>
    </div>
  );
}
