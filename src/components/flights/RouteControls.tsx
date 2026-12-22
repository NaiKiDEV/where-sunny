import { useState, type ReactNode } from 'react';
import { ChevronDown, TrainFront } from 'lucide-react';
import { searchAirports } from '../../core/airports/search';
import type { Airport } from '../../core/airports/types';
import type { FlightLink } from '../../core/flights/flightLinks';
import { LinkPill } from '../ui/LinkPill';

export interface Endpoint {
  code?: string;
  label: string;
  note?: string;
}

export function AirportPicker({
  airports,
  placeholder,
  allowAuto,
  onSelect,
  onClose,
}: {
  airports: Airport[];
  placeholder: string;
  allowAuto: boolean;
  onSelect: (airport: Airport | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const results = searchAirports(query, airports, 6).filter((a) => a.iata);

  return (
    <div className="flight-picker">
      <input
        autoFocus
        className="flight-picker-input"
        type="text"
        value={query}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.stopPropagation();
          onClose();
        }}
      />
      {allowAuto && (
        <button
          type="button"
          className="flight-picker-option flight-picker-auto"
          onClick={() => onSelect(null)}
        >
          Use the nearest airport again
        </button>
      )}
      {results.map((airport) => (
        <button
          key={airport.key}
          type="button"
          className="flight-picker-option"
          onClick={() => onSelect(airport)}
        >
          <span className="flight-picker-text">
            <span className="flight-picker-name">{airport.name}</span>
            {airport.municipality && (
              <span className="flight-picker-city">{airport.municipality}</span>
            )}
          </span>
          <span className="airport-code">{airport.iata}</span>
        </button>
      ))}
      {query.trim() && results.length === 0 && (
        <p className="flight-links-note">No airports match &ldquo;{query.trim()}&rdquo;.</p>
      )}
    </div>
  );
}

export function RouteEnd({
  side,
  end,
  open,
  onToggle,
  children,
}: {
  side: string;
  end: Endpoint | null;
  open: boolean;
  onToggle: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="flight-route-end">
      <button
        type="button"
        className="flight-route-row"
        aria-expanded={open}
        title={end ? `Change ${side.toLowerCase()} airport` : undefined}
        onClick={onToggle}
      >
        <span className="flight-route-body">
          <span className="flight-route-side">{side}</span>
          <span className={end ? 'flight-route-name' : 'flight-route-name flight-route-empty'}>
            {end ? end.label : 'Choose an airport'}
          </span>
          {end?.note && <span className="flight-route-note">{end.note}</span>}
        </span>
        {end?.code && <span className="airport-code">{end.code}</span>}
        <ChevronDown className="flight-route-chevron" size={17} aria-hidden />
      </button>
      {open && children}
    </div>
  );
}

export function RouteLinks({ links, groundUrl }: { links: FlightLink[]; groundUrl: string | null }) {
  if (links.length === 0 && groundUrl === null) return null;
  return (
    <div className="link-pills">
      {links.map((link) => (
        <LinkPill key={link.provider} href={link.url} label={link.label} />
      ))}
      {groundUrl !== null && (
        <LinkPill href={groundUrl} label="Trains, buses & ferries" icon={TrainFront} />
      )}
    </div>
  );
}
