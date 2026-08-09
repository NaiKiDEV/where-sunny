import type { LucideIcon } from 'lucide-react';

export interface TabBarItem {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Optional count, e.g. saved trips. Render nothing when absent or 0. */
  badge?: number;
}

export interface TabBarProps {
  items: TabBarItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

/**
 * Floating bottom navigation (v2 design node wUW0T, "Tab Bar"). Takes a list
 * and maps it rather than assuming four tabs, so the same bar serves any
 * count. Across the design file's 15 instances the only overrides are which
 * tab is active; one instance fills its active tab with `$surface-2` instead
 * of `$control-tint` - a slip in the source, not a second variant - so every
 * tab here standardises on `$control-tint`.
 *
 * Purely presentational: the screen that docks this bar owns fixed
 * positioning and safe-area padding, not this component.
 */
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
