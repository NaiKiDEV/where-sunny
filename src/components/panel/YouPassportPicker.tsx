import { useMemo, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { useCountryList } from '../../hooks/useCountryList';
import { useAppStore } from '../../state/store';
import { ScreenHeader } from '../ui/ScreenHeader';
import { SearchField } from '../ui/SearchField';
import { SectionLabel } from '../ui/SectionLabel';
import { YouOptionRow } from './YouOptionRow';

interface YouPassportPickerProps {
  onBack: () => void;
}

export function YouPassportPicker({ onBack }: YouPassportPickerProps) {
  const passportCountry = useAppStore((s) => s.passportCountry);
  const setPassportCountry = useAppStore((s) => s.setPassportCountry);
  const { countries } = useCountryList();
  const [query, setQuery] = useState('');

  const trimmed = query.trim().toLowerCase();
  const results = useMemo(
    () =>
      trimmed
        ? countries.filter(
            (c) => c.name.toLowerCase().includes(trimmed) || c.code.toLowerCase().includes(trimmed),
          )
        : countries,
    [countries, trimmed],
  );

  const select = (code: string | null) => {
    setPassportCountry(code);
    onBack();
  };

  return (
    <div className="you-detail">
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button type="button" className="back-button" onClick={onBack} aria-label="Back to You">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <ScreenHeader title="Passport" className="you-detail-header-block" />
        </div>
      </header>
      <SearchField
        value={query}
        onChange={setQuery}
        onClear={() => setQuery('')}
        placeholder="Search countries"
        ariaLabel="Search countries"
      />
      {trimmed !== '' && <SectionLabel text="Countries" meta={results.length} />}
      {trimmed !== '' && results.length === 0 ? (
        <p className="you-option-empty">No countries match &ldquo;{query.trim()}&rdquo;.</p>
      ) : (
        <div className="you-option-list" role="radiogroup" aria-label="Passport country">
          {trimmed === '' && (
            <YouOptionRow label="Not set" active={passportCountry === null} onClick={() => select(null)} />
          )}
          {results.map((country) => (
            <YouOptionRow
              key={country.code}
              label={
                <>
                  <span className="you-option-code">{country.code}</span>
                  {country.name}
                </>
              }
              active={country.code === passportCountry}
              onClick={() => select(country.code)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
