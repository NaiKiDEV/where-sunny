import { useState } from 'react';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { useEscapeKey } from './overlayHooks';

export interface SelectOption<T extends string> {
  id: T;
  label: string;
  hint?: string;
}

type SelectVariant = 'floating' | 'inset';

interface SelectMenuProps<T extends string> {
  options: SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  Icon: LucideIcon;
  variant?: SelectVariant;
}

export function SelectMenu<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  Icon,
  variant = 'floating',
}: SelectMenuProps<T>) {
  const [isOpen, setOpen] = useState(false);
  const current = options.find((option) => option.id === value);

  useEscapeKey(isOpen, () => setOpen(false));

  return (
    <div className="select-menu">
      <button
        type="button"
        className={`select-chip${variant === 'inset' ? ' select-chip--inset' : ''}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        <Icon className="select-chip-icon" size={16} strokeWidth={2.2} aria-hidden />
        <span className="select-chip-value">{current?.label ?? 'Select'}</span>
        <ChevronDown className="select-chip-caret" size={15} aria-hidden />
      </button>
      {isOpen && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="menu-popover" role="menu" aria-label={ariaLabel}>
            <p className="menu-popover-title">{ariaLabel}</p>
            {options.map((option) => {
              const isActive = option.id === value;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  className={`menu-item touch-target${isActive ? ' is-active' : ''}`}
                  onClick={() => {
                    onChange(option.id);
                    setOpen(false);
                  }}
                >
                  <span className="menu-item-icon" aria-hidden>
                    {isActive && <Check size={18} strokeWidth={2.4} />}
                  </span>
                  <span className="menu-item-text">
                    <span className="menu-item-label">{option.label}</span>
                    {option.hint && <span className="menu-item-hint">{option.hint}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
