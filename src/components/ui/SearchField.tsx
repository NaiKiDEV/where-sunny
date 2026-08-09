import { CircleX, Search } from 'lucide-react';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Clears the query. The clear button only shows when there is something to clear. */
  onClear?: () => void;
  placeholder?: string;
  /** Labels the input for assistive tech - required, since there is no visible label. */
  ariaLabel: string;
  autoFocus?: boolean;
  className?: string;
}

/**
 * Query input for search surfaces (v2 design node OhFHU, "Search Field").
 *
 * The design canvas draws three things a live input replaces outright: the
 * typed word is a real `<input type="search">` (Pencil cannot render a
 * focused control), the hand-drawn caret is the input's native caret coloured
 * via `caret-color`, and the flex spring pushing the clear button to the edge
 * is just the input growing (`flex: 1`) - none of the three become elements.
 */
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
          className="search-field-clear touch-target"
          aria-label="Clear search"
          onClick={onClear}
        >
          <CircleX size={18} strokeWidth={2} aria-hidden />
        </button>
      )}
    </div>
  );
}
