import { useEffect, useMemo, useState } from 'react';
import { MapPin, Plane, Star, type LucideIcon } from 'lucide-react';
import { searchAirports } from '../../core/airports/search';
import { airportToPlace, type Airport } from '../../core/airports/types';
import type { Place } from '../../core/types';
import type { GeoMatch } from '../../core/weather/geocoding';
import { searchPlaces } from '../../core/weather/geocoding';
import { useAirports } from '../../hooks/useAirports';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { FlightSearch } from '../flights/FlightSearch';
import { useGeolocation } from '../../hooks/useGeolocation';
import { MAX_PINS, useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { FullscreenView } from '../ui/FullscreenView';
import { SearchField } from '../ui/SearchField';
import { SearchMatchRow } from '../ui/SearchMatchRow';
import { SectionLabel } from '../ui/SectionLabel';
import { useEscapeKey, useReturnFocus } from './overlayHooks';
import { Segmented } from './Segmented';
import { SearchBrightest } from './SearchBrightest';
import { SearchRecents } from './SearchRecents';

const SEARCH_DEBOUNCE_MS = 300;
const MIN_QUERY = 2;

type DestMode = 'explore' | 'airport' | 'flights';
const DEST_TABS: { id: DestMode; label: string }[] = [
  { id: 'explore', label: 'Places' },
  { id: 'airport', label: 'Airports' },
  { id: 'flights', label: 'Flights' },
];

/** Hint under the tabs (design nodes i2j49U / eJ13q / k4Gy8R), one per mode. */
const HINTS: Record<DestMode, string> = {
  explore: 'Any town, beach or trailhead · we score it the same way we score home.',
  airport:
    'Any airport with scheduled flights, by IATA/ICAO code or name. Tap one for its forecast, official site and Wikipedia.',
  flights: 'Price a route between any two airports. Dates start from your travel window and stay editable.',
};

function matchToPlace(match: GeoMatch): Place {
  return {
    key: `p${match.id}`,
    kind: 'pin',
    name: match.name,
    country: match.country,
    countryCode: match.countryCode,
    admin1: match.admin1,
    lat: match.lat,
    lon: match.lon,
    population: match.population ?? 0,
    elevation: match.elevation,
  };
}

/** Pins cloned from an airport preview share the detail view's `p:`-prefixed key. */
function airportPinKey(airport: Airport): string {
  return `p:${airport.key}`;
}

interface ResultRowProps {
  icon: LucideIcon;
  name: string;
  /** Airport IATA code, badged before the name. Places have none. */
  code?: string;
  meta: string;
  isWatched: boolean;
  isPinLimitReached: boolean;
  onSelect: () => void;
  onTogglePin: () => void;
  pinLabel: string;
}

/**
 * One place/airport result: SearchMatchRow rendered scoreless (GeoMatch and
 * Airport carry no score before a forecast loads - docs/V2-MIGRATION-STATE.md
 * §4a) plus a watch toggle alongside it. The design draws the toggle on its
 * airport row (node nY4wL) and a score pill in its place row's slot; with no
 * score to put there, the toggle stands in for both so watching a place never
 * requires opening it first.
 */
function ResultRow({
  icon,
  name,
  code,
  meta,
  isWatched,
  isPinLimitReached,
  onSelect,
  onTogglePin,
  pinLabel,
}: ResultRowProps) {
  return (
    <li className="search-result-row">
      <SearchMatchRow icon={icon} name={name} code={code} region={meta} onClick={onSelect} />
      <button
        type="button"
        className={`pin-toggle${isWatched ? ' is-pinned' : ''}`}
        aria-label={pinLabel}
        disabled={!isWatched && isPinLimitReached}
        onClick={onTogglePin}
      >
        <Star size={18} strokeWidth={2} fill={isWatched ? 'currentColor' : 'none'} aria-hidden />
      </button>
    </li>
  );
}

/**
 * Search: places, airports, or a flight route (v2 design nodes tBiTU, a7xUsh,
 * w4cMq - "05 Search", "05b · airports", "05c · flights").
 *
 * A FullscreenView, not a dialog. The design draws all three as whole screens
 * with the tab dock still on its perch, and the reason shows up the moment a
 * query returns more than a handful of rows: a card capped at 70dvh left the
 * results a scroll region a few rows tall inside a page that could not scroll.
 *
 * The screens have no heading of their own - the tabs and the hint say what you
 * are doing. Only the two modes without tabs need a title: flights puts one
 * where the query field would be (node wEXLl), and origin - which the design
 * never drew - keeps one because nothing else on it explains the ask.
 */
export function SearchScreen() {
  const searchMode = useAppStore((s) => s.searchMode);
  const openSearch = useAppStore((s) => s.openSearch);
  const closeSearch = useAppStore((s) => s.closeSearch);
  const setOrigin = useAppStore((s) => s.setOrigin);
  const pinned = useAppStore((s) => s.pinned);
  const addPin = useAppStore((s) => s.addPin);
  const removePin = useAppStore((s) => s.removePin);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const setPreviewPlace = useAppStore((s) => s.setPreviewPlace);
  const pushRecentPlace = useAppStore((s) => s.pushRecentPlace);
  const { locate, status: geoStatus, error: geoError } = useGeolocation();
  const { airports, isLoading: airportsLoading } = useAirports();
  const { isBanned } = useBannedFilter();

  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<GeoMatch[]>([]);
  const [isSearching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const isOpen = searchMode !== null;
  const isAirport = searchMode === 'airport';
  const isFlights = searchMode === 'flights';
  const isExplore = searchMode === 'explore';
  const isOrigin = searchMode === 'origin';
  const isDestination = isExplore || isAirport || isFlights;
  const pinnedKeys = new Set(pinned.map((p) => p.key));
  const isPinLimitReached = pinned.length >= MAX_PINS;

  const trimmed = query.trim();
  const airportMatches = useMemo(
    () => (isAirport && trimmed.length >= MIN_QUERY ? searchAirports(trimmed, airports) : []),
    [isAirport, trimmed, airports],
  );
  // Geocoding already drops built-in bans; this also hides the user's own picks.
  const visibleMatches = matches.filter(
    (m) => !isBanned({ country: m.country, countryCode: m.countryCode }),
  );

  // Escape backs out, and focus returns to the chip that opened the screen.
  // No focus trap: the dock stays visible and tappable here (FullscreenView
  // explains why), so Tab has to be able to reach it.
  useEscapeKey(isOpen, closeSearch);
  useReturnFocus(isOpen);

  // Geocoding only backs the place modes; airports search a bundled list
  // locally and the flights tab has its own pickers.
  useEffect(() => {
    if (!isOpen || isAirport || isFlights) return;
    if (trimmed.length < MIN_QUERY) {
      setMatches([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    setSearchError(null);
    // `cancelled` also discards responses that resolve out of order after
    // further keystrokes, not just pending timeouts
    let cancelled = false;
    const handle = setTimeout(async () => {
      try {
        const found = await searchPlaces(trimmed);
        if (!cancelled) setMatches(found);
      } catch {
        if (!cancelled) setSearchError('Search failed - check your connection.');
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [trimmed, isOpen, isAirport, isFlights]);

  if (!isOpen) return null;

  const placeholder = isAirport ? 'Airport code or name - e.g. FRA' : 'Search a city or town…';
  const ariaLabel = isOrigin
    ? 'Set your starting point'
    : isAirport
      ? 'Find an airport'
      : isFlights
        ? 'Search flight prices'
        : 'Add a place of interest';
  const hint = isDestination ? HINTS[searchMode as DestMode] : null;

  const pickPlace = (match: GeoMatch) => {
    if (isOrigin) {
      setOrigin({ lat: match.lat, lon: match.lon, label: match.name });
    } else {
      const place = matchToPlace(match);
      // A watched place already has a cached forecast - jump straight to it.
      // Anything else opens as a preview: full details, nothing committed yet.
      pushRecentPlace(place);
      if (pinnedKeys.has(place.key)) selectPlace(place.key);
      else setPreviewPlace(place);
      closeSearch();
    }
    setQuery('');
    setMatches([]);
  };

  const togglePlacePin = (match: GeoMatch) => {
    const key = `p${match.id}`;
    if (pinnedKeys.has(key)) removePin(key);
    else addPin(matchToPlace(match));
  };

  const pickAirport = (airport: Airport) => {
    const watchKey = airportPinKey(airport);
    // Store the standalone airport Place so recents re-open it as a preview.
    pushRecentPlace(airportToPlace(airport));
    if (pinnedKeys.has(watchKey)) selectPlace(watchKey);
    else setPreviewPlace(airportToPlace(airport));
    closeSearch();
    setQuery('');
  };

  const toggleAirportPin = (airport: Airport) => {
    const key = airportPinKey(airport);
    if (pinnedKeys.has(key)) removePin(key);
    else addPin({ ...airportToPlace(airport), kind: 'pin', key });
  };

  // A search the user typed always resolves visibly (§8): an empty <ul> left the
  // query sitting above blank space, with no way to tell a typo from a stall.
  const hasQuery = trimmed.length >= MIN_QUERY;
  const showAirportEmpty = isAirport && hasQuery && !airportsLoading && airportMatches.length === 0;
  const showPlaceEmpty =
    !isAirport && !isFlights && hasQuery && !isSearching && !searchError && visibleMatches.length === 0;
  // Geocoding found places but the ban list hid every one - saying "no matches"
  // there would be untrue and would point at the wrong fix.
  const isAllBanned = showPlaceEmpty && matches.length > 0;

  return (
    <FullscreenView ariaLabel={ariaLabel} docked className="search-screen">
      {/* Origin has no tabs and no drawn design to lean on, so its title stays a
          block of its own above the field rather than sharing the row the way
          the flights title (which replaces the field) does. */}
      {isOrigin && <h2 className="search-title">Where are you starting from?</h2>}
      <div className="search-row">
        {isFlights ? (
          <h2 className="search-title">Find flights</h2>
        ) : (
          <>
            <SearchField
              value={query}
              onChange={setQuery}
              onClear={() => setQuery('')}
              placeholder={placeholder}
              ariaLabel={ariaLabel}
              autoFocus
            />
          </>
        )}
        <button type="button" className="search-cancel touch-target" onClick={closeSearch}>
          Cancel
        </button>
      </div>
      {isDestination && (
        <Segmented
          options={DEST_TABS}
          value={searchMode as DestMode}
          onChange={(mode) => openSearch(mode)}
          ariaLabel="Search places, airports, or flights"
          variant="inset"
        />
      )}
      {isOrigin && (
        <ButtonGhost
          icon={MapPin}
          label={geoStatus === 'locating' ? 'Locating…' : 'Use my location'}
          onClick={locate}
          disabled={geoStatus === 'locating'}
        />
      )}
      {hint && (
        <p className="search-hint">
          {hint}
          {isExplore && isPinLimitReached && ` You're watching ${MAX_PINS} places - the max.`}
        </p>
      )}
      {geoError && <p className="search-error">{geoError}</p>}
      {searchError && <p className="search-error">{searchError}</p>}
      {isSearching && <p className="search-hint">Searching…</p>}
      {isAirport && airportsLoading && hasQuery && <p className="search-hint">Loading airport list…</p>}

      {isFlights ? (
        <FlightSearch />
      ) : isAirport ? (
        <section className="search-section" aria-label="Airport matches">
          {hasQuery && <SectionLabel text="Airports" meta={`${airportMatches.length} found`} />}
          {airportMatches.length > 0 && (
            <ul className="search-results">
              {airportMatches.map((airport) => {
                const isWatched = pinnedKeys.has(airportPinKey(airport));
                return (
                  <ResultRow
                    key={airport.key}
                    icon={Plane}
                    code={airport.iata || undefined}
                    name={airport.name}
                    meta={`${[airport.municipality, airport.country].filter(Boolean).join(', ')} · tap for details`}
                    isWatched={isWatched}
                    isPinLimitReached={isPinLimitReached}
                    onSelect={() => pickAirport(airport)}
                    onTogglePin={() => toggleAirportPin(airport)}
                    pinLabel={isWatched ? `Stop watching ${airport.name}` : `Watch ${airport.name}`}
                  />
                );
              })}
            </ul>
          )}
          {showAirportEmpty && (
            <p className="search-empty">
              No airports match &ldquo;{trimmed}&rdquo; - try the IATA or ICAO code, or the city
              name.
            </p>
          )}
        </section>
      ) : (
        <>
          {hasQuery && (
            <section className="search-section" aria-label="Place matches">
              <SectionLabel text="Matches" meta={`${visibleMatches.length} found`} />
              {visibleMatches.length > 0 && (
                <ul className="search-results">
                  {visibleMatches.map((match) => {
                    const isPinned = pinnedKeys.has(`p${match.id}`);
                    return (
                      <ResultRow
                        key={match.id}
                        icon={MapPin}
                        name={match.name}
                        meta={`${[match.admin1, match.country].filter(Boolean).join(', ')}${isOrigin ? ' · tap to start here' : ' · tap for details'}`}
                        isWatched={isPinned}
                        isPinLimitReached={isPinLimitReached}
                        onSelect={() => pickPlace(match)}
                        onTogglePin={() => togglePlacePin(match)}
                        pinLabel={isPinned ? `Stop watching ${match.name}` : `Watch ${match.name}`}
                      />
                    );
                  })}
                </ul>
              )}
              {showPlaceEmpty && (
                <p className="search-empty">
                  {isAllBanned ? (
                    <>
                      Every match for &ldquo;{trimmed}&rdquo; sits in a banned country - check your
                      ban list in settings.
                    </>
                  ) : (
                    <>
                      No places match &ldquo;{trimmed}&rdquo; - try a broader search, or a larger
                      town nearby.
                    </>
                  )}
                </p>
              )}
            </section>
          )}
          {/* Recents and the ranked shortlist stay put while a query runs - the
              design shows all three at once (node tBiTU), because a recent is a
              way back to somewhere you already looked at, not a stand-in for a
              search you have not typed yet. Origin mode skips both: they lead to
              a place detail, which is not what "where do you start" is asking. */}
          {!isOrigin && (
            <>
              <SearchRecents />
              <SearchBrightest />
            </>
          )}
        </>
      )}
    </FullscreenView>
  );
}
