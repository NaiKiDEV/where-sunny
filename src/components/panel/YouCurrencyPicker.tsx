import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { currencyName, searchCurrencies } from '../../core/currency';
import { useAppStore } from '../../state/store';
import { ScreenHeader } from '../ui/ScreenHeader';
import { SearchField } from '../ui/SearchField';
import { SectionLabel } from '../ui/SectionLabel';
import { YouOptionRow } from './YouOptionRow';

interface YouCurrencyPickerProps {
  onBack: () => void;
}

/**
 * You's currency pushed surface (docs/V2-MIGRATION-STATE.md §4c) - a
 * search-then-pick flow (searchCurrencies already covers ~130 codes),
 * built as its own screen so picking a currency never has to unmount the
 * mobile drawer.
 */
export function YouCurrencyPicker({ onBack }: YouCurrencyPickerProps) {
  const currency = useAppStore((s) => s.currency);
  const setCurrency = useAppStore((s) => s.setCurrency);
  const [query, setQuery] = useState('');
  const trimmed = query.trim();
  const results = searchCurrencies(query);

  const select = (code: string) => {
    setCurrency(code);
    onBack();
  };

  return (
    <div className="you-detail">
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button type="button" className="back-button" onClick={onBack} aria-label="Back to You">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <ScreenHeader title="Currency" className="you-detail-header-block" />
        </div>
      </header>
      <SearchField
        value={query}
        onChange={setQuery}
        onClear={() => setQuery('')}
        placeholder="Search currencies"
        ariaLabel="Search currencies"
      />
      {trimmed !== '' && <SectionLabel text="Currencies" meta={results.length} />}
      {results.length === 0 ? (
        <p className="you-option-empty">No currencies match &ldquo;{trimmed}&rdquo;.</p>
      ) : (
        <div className="you-option-list" role="radiogroup" aria-label="Flight price currency">
          {results.map((code) => (
            <YouOptionRow
              key={code}
              label={
                <>
                  <span className="you-option-code">{code}</span>
                  {currencyName(code) ?? code}
                </>
              }
              active={code === currency}
              onClick={() => select(code)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
