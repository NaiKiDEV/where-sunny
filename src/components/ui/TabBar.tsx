import type { CSSProperties } from 'react';
import type { LucideIcon } from 'lucide-react';
import { usePull } from './usePull';

export interface TabBarItem<T extends string = string> {
  id: T;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export interface TabBarProps<T extends string = string> {
  items: TabBarItem<T>[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
}

export function TabBar<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
}: TabBarProps<T>) {
  const classes = className ? `tab-bar ${className}` : 'tab-bar';
  const activeIndex = items.findIndex((item) => item.id === value);
  const pull = usePull(activeIndex);
  const position = { '--tab-count': items.length, '--tab-index': activeIndex } as CSSProperties;

  return (
    <nav className={classes} aria-label={ariaLabel} style={position} {...pull}>
      {activeIndex >= 0 && (
        <span className="tab-bar-indicator" aria-hidden>
          <span className="tab-bar-indicator-fill" />
        </span>
      )}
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
            {hasBadge && <span className="visually-hidden">{`, ${item.badge}`}</span>}
          </button>
        );
      })}
    </nav>
  );
}
