import type { LucideIcon } from 'lucide-react';

export interface TabBarItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export interface TabBarProps {
  items: TabBarItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

export function TabBar({ items, value, onChange, ariaLabel, className }: TabBarProps) {
  const classes = className ? `tab-bar ${className}` : 'tab-bar';

  return (
    <nav className={classes} aria-label={ariaLabel}>
      {items.map((item) => {
        const isActive = item.id === value;
        const Icon = item.icon;
        const hasBadge = typeof item.badge === 'number' && item.badge > 0;

        return (
          <button
            key={item.id}
            type="button"
            className={`tab-bar-tab touch-target${isActive ? ' is-active' : ''}`}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onChange(item.id)}
          >
            <span className="tab-bar-icon-wrap">
              <Icon className="tab-bar-icon" size={21} strokeWidth={2} aria-hidden />
              {hasBadge && (
                <span className="tab-bar-badge" aria-hidden>
                  {item.badge}
                </span>
              )}
            </span>
            <span className="tab-bar-label">{item.label}</span>
            {/* The badge sits as a visual overlay on the icon, never inside the
                visible label - but it still has to reach assistive tech. A
                visually-hidden suffix reads as "Trips, 3" instead of splicing a
                bare digit into the label or replacing it via aria-label. */}
            {hasBadge && <span className="visually-hidden">{`, ${item.badge}`}</span>}
          </button>
        );
      })}
    </nav>
  );
}
