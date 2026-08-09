import { Bell, CalendarRange, ListOrdered, LocateFixed, Search, Sun } from 'lucide-react';
import { useGeolocation } from '../../hooks/useGeolocation';
import { SCORE_BANDS } from '../../lib/scoreColor';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { ButtonPrimary } from '../ui/ButtonPrimary';
import { PlaceFeatureRow } from '../ui/PlaceFeatureRow';
import { SectionLabel } from '../ui/SectionLabel';
import { SuggestedDestinations } from './SuggestedDestinations';

const GLOOMY_WORD = SCORE_BANDS[0].word;
const GLORIOUS_WORD = SCORE_BANDS[SCORE_BANDS.length - 1].word;

export function WelcomeOverlay() {
  const openSearch = useAppStore((s) => s.openSearch);
  const { locate, status, error } = useGeolocation();
  const isLocating = status === 'locating';

  return (
    <div className="welcome-overlay">
      <div className="welcome-content">
        <div className="welcome-brand">
          <Sun className="welcome-brand-icon" size={18} strokeWidth={2} aria-hidden />
          <span className="welcome-brand-name">Where Sunny</span>
        </div>
        <h1 className="welcome-headline">Go where the light actually is.</h1>
        <p className="welcome-lede">
          Set a starting point and Where Sunny ranks every place inside your travel range by the
          sun it will actually get - hour by hour, not by the shape of a forecast icon.
        </p>
        <div className="welcome-ramp">
          <div className="welcome-ramp-bar" aria-hidden>
            <span className="welcome-ramp-band" />
            <span className="welcome-ramp-band" />
            <span className="welcome-ramp-band" />
            <span className="welcome-ramp-band" />
            <span className="welcome-ramp-band" />
          </div>
          <div className="welcome-ramp-labels">
            <span>{GLOOMY_WORD}</span>
            <span>{GLORIOUS_WORD}</span>
          </div>
        </div>
        <div className="welcome-actions">
          <ButtonPrimary
            icon={LocateFixed}
            label={isLocating ? 'Locating…' : 'Use my location'}
            onClick={locate}
            disabled={isLocating}
            fullWidth
          />
          <ButtonGhost
            icon={Search}
            label="Search a place"
            variant="raised"
            fullWidth
            onClick={() => openSearch('origin')}
          />
        </div>
        {error && <p className="welcome-error">{error}</p>}
        <p className="welcome-privacy">Your location stays on the device · no account needed</p>
        <hr className="welcome-divider" />
        <SectionLabel text="What you get" />
        <div className="welcome-promises">
          <PlaceFeatureRow
            icon={ListOrdered}
            title="Ranked, never just listed"
            description="The brightest place gets the top of the page and the biggest number. Everything else falls in behind it."
          />
          <PlaceFeatureRow
            icon={CalendarRange}
            title="Days as well as places"
            description="Saturday in Cádiz can beat every hour of today in Seville. Where Sunny compares both at once."
          />
          <PlaceFeatureRow
            icon={Bell}
            title="Watch and be told"
            description="Save a place and we tell you when its forecast turns brighter than it was."
          />
        </div>
        {/* Not part of the 01 First run design node - kept from the v1 screen so a
            user without geolocation still has a one-tap way into a place. */}
        <SuggestedDestinations />
        <p className="welcome-attribution">
          Weather by Open-Meteo · Places from GeoNames · Map © OpenStreetMap contributors
        </p>
      </div>
    </div>
  );
}
