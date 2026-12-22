import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, X } from 'lucide-react';
import { BANNED_COUNTRIES } from '../../core/bannedCountries';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useCountryList } from '../../hooks/useCountryList';
import { useAppStore } from '../../state/store';
import { useEscapeKey, useFocusTrap } from './overlayHooks';
import { Scrollbar } from '../ui/Scrollbar';

const MAX_ADD_RESULTS = 8;

export function BannedCountriesSheet() {
  const isOpen = useAppStore((s) => s.bannedManagerOpen);
  const close = useAppStore((s) => s.closeBannedManager);
  const userBans = useAppStore((s) => s.userBannedCountries);
  const addUserBan = useAppStore((s) => s.addUserBan);
  const removeUserBan = useAppStore((s) => s.removeUserBan);
  const { countries } = useCountryList();
  const { codes } = useBannedFilter();
  const [query, setQuery] = useState('');
  const sheetRef = useRef<HTMLDivElement>(null);

  useEscapeKey(isOpen, close);
  useFocusTrap(isOpen, sheetRef);

  const nameByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const country of countries) map.set(country.code, country.name);
    return map;
  }, [countries]);

  const trimmed = query.trim().toLowerCase();
  const addMatches = useMemo(() => {
    if (!trimmed) return [];
    return countries
      .filter((c) => !codes.has(c.code))
      .filter(
        (c) => c.name.toLowerCase().includes(trimmed) || c.code.toLowerCase().includes(trimmed),
      )
      .slice(0, MAX_ADD_RESULTS);
  }, [countries, codes, trimmed]);

  if (!isOpen) return null;

  const addBan = (code: string) => {
    addUserBan(code);
    setQuery('');
  };

  return createPortal(
    <div className="score-info-backdrop" onClick={close}>
      <div
        ref={sheetRef}
        className="score-info-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Hidden countries"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="score-info-head">
          <h2 className="score-info-title">Hidden countries</h2>
          <button
            type="button"
            className="score-info-close touch-target"
            aria-label="Close"
            onClick={close}
          >
            <X size={18} strokeWidth={2} aria-hidden />
          </button>
        </header>

        <div className="score-info-scroll">
          <p className="score-info-lede">
            Places in these countries are left out of search, results, the map and trips.
          </p>

          <section className="banned-group">
            <h3 className="banned-group-title">Always hidden</h3>
            <ul className="banned-list">
              {BANNED_COUNTRIES.map((country) => (
                <li key={country.code} className="banned-row is-locked">
                  <span className="banned-row-name">
                    {country.name} <span className="banned-row-code">{country.code}</span>
                  </span>
                  <span className="banned-row-lock" aria-hidden>
                    <Lock size={15} strokeWidth={2} />
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="banned-group">
            <h3 className="banned-group-title">Hidden by you</h3>
            {userBans.length === 0 ? (
              <p className="banned-empty">None yet.</p>
            ) : (
              <ul className="banned-list">
                {userBans.map((code) => {
                  const name = nameByCode.get(code) ?? code;
                  return (
                    <li key={code} className="banned-row">
                      <span className="banned-row-name">
                        {name} <span className="banned-row-code">{code}</span>
                      </span>
                      <button
                        type="button"
                        className="banned-row-remove touch-target"
                        aria-label={`Stop hiding ${name}`}
                        onClick={() => removeUserBan(code)}
                      >
                        <X size={16} strokeWidth={2} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="banned-group">
            <h3 className="banned-group-title">Hide a country</h3>
            <input
              className="search-input banned-add-input"
              type="search"
              placeholder="Search countries..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search countries to hide"
            />
            {trimmed !== '' && addMatches.length === 0 && (
              <p className="banned-empty">No countries match that search.</p>
            )}
            {addMatches.length > 0 && (
              <ul className="banned-add-results">
                {addMatches.map((country) => (
                  <li key={country.code} className="search-result-row">
                    <button
                      type="button"
                      className="search-result banned-add-result"
                      onClick={() => addBan(country.code)}
                    >
                      <span className="search-result-name">
                        {country.name} <span className="banned-row-code">{country.code}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <Scrollbar />
      </div>
    </div>,
    document.body,
  );
}
