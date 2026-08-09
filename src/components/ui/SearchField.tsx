import { CircleX, Search } from 'lucide-react';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  ariaLabel: string;
  autoFocus?: boolean;
  className?: string;
}

export function SearchField({
  value,
  onChange,
  onClear,
  placeholder,
  ariaLabel,
  autoFocus,
  className,
}: SearchFieldProps) {
  const classes = className ? `search-field ${className}` : 'search-field';

  return (
    <div className={classes}>
      <Search className="search-field-icon" size={18} strokeWidth={2} aria-hidden />
      <input
        type="search"
        className="search-field-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoFocus={autoFocus}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      {value.length > 0 && onClear && (
        <button
          type="button"
          className="search-field-clear"
          aria-label="Clear search"
          onClick={onClear}
        >
          <CircleX size={18} strokeWidth={2} aria-hidden />
        </button>
      )}
    </div>
  );
}
