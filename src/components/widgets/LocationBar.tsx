import { useState, type ReactNode } from 'react';
import { ChevronDown, MapPin, Plane, Search, Sun } from 'lucide-react';
import { useAppStore, type SearchMode } from '../../state/store';
import { useEscapeKey } from './overlayHooks';
import { WeatherLayerControl } from './WeatherLayerControl';

function LocationMenu() {
  const origin = useAppStore((s) => s.origin);
  const openSearch = useAppStore((s) => s.openSearch);
  const selectPlace = useAppStore((s) => s.selectPlace);
  const [isOpen, setOpen] = useState(false);

  useEscapeKey(isOpen, () => setOpen(false));

  return (
    <div className="location-menu">
      <button
        type="button"
        className="location-chip"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setOpen((v) => !v)}
      >
        <Sun className="location-chip-icon" size={16} strokeWidth={2.2} aria-hidden />
        <span className="location-chip-label">{origin?.label ?? 'Set location'}</span>
        <ChevronDown className="location-chip-caret" size={15} aria-hidden />
      </button>
      {isOpen && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="menu-popover" role="menu" aria-label="Location actions">
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                selectPlace('home');
                setOpen(false);
              }}
            >
              <span className="menu-item-icon" aria-hidden>
                <Sun size={18} strokeWidth={2} />
              </span>
              <span className="menu-item-text">
                <span className="menu-item-label">My location's forecast</span>
                <span className="menu-item-hint">Full sun breakdown where you are</span>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                openSearch('origin');
                setOpen(false);
              }}
            >
              <span className="menu-item-icon" aria-hidden>
                <MapPin size={18} strokeWidth={2} />
              </span>
              <span className="menu-item-text">
                <span className="menu-item-label">Change starting point</span>
                <span className="menu-item-hint">Search for a different location</span>
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

interface SearchChipProps {
  mode: SearchMode;
  label: string;
  icon: ReactNode;
}

function SearchChip({ mode, label, icon }: SearchChipProps) {
  const openSearch = useAppStore((s) => s.openSearch);
  return (
    <button type="button" className="icon-chip" aria-label={label} onClick={() => openSearch(mode)}>
      {icon}
    </button>
  );
}

interface LocationBarProps {
  isFetching: boolean;
  mobile?: boolean;
}

export function LocationBar({ isFetching, mobile = false }: LocationBarProps) {
  return (
    <div className={`top-controls-row${mobile ? ' top-controls-mobile' : ''}`}>
      <LocationMenu />
      {isFetching && <span className="fetch-hint">Updating...</span>}
      <div className="control-cluster">
        <SearchChip
          mode="explore"
          label="Search a destination"
          icon={<Search size={18} strokeWidth={2} aria-hidden />}
        />
        {!mobile && (
          <SearchChip
            mode="airport"
            label="Find an airport"
            icon={<Plane size={18} strokeWidth={2} aria-hidden />}
          />
        )}
        {mobile && <WeatherLayerControl />}
      </div>
    </div>
  );
}
