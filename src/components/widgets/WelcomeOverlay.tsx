import { Bell, CalendarRange, ListOrdered, LocateFixed, Search, Sun } from 'lucide-react';
import { useGeolocation } from '../../hooks/useGeolocation';
import { SCORE_BANDS } from '../../lib/scoreColor';
import { useAppStore } from '../../state/store';
import { ButtonGhost } from '../ui/ButtonGhost';
import { ButtonPrimary } from '../ui/ButtonPrimary';
import { PlaceFeatureRow } from '../ui/PlaceFeatureRow';
import { Scrollbar } from '../ui/Scrollbar';
import { SectionLabel } from '../ui/SectionLabel';
import { SuggestedDestinations } from './SuggestedDestinations';

const GLOOMY_WORD = SCORE_BANDS[0].word;
const GLORIOUS_WORD = SCORE_BANDS[SCORE_BANDS.length - 1].word;

export function WelcomeOverlay() {
  const openSearch = useAppStore((s) => s.openSearch);
  const { locate, status, error } = useGeolocation();
  const isLocating = status === 'locating';

  return (
    <>
      <div className="welcome-overlay">
        <div className="welcome-content">
          <div className="welcome-brand">
            <Sun className="welcome-brand-icon" size={18} strokeWidth={2} aria-hidden />
            <span className="welcome-brand-name">Where Sunny</span>
          </div>
          <h1 className="welcome-headline">Find the sun</h1>
          <p className="welcome-lede">
            Pick a starting point to see which places nearby will be sunniest on your dates.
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
              label={isLocating ? 'Locating...' : 'Use my location'}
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
          <p className="welcome-privacy">No account. Your location stays on this device.</p>
          <hr className="welcome-divider" />
          <SectionLabel text="What it does" />
          <div className="welcome-promises">
            <PlaceFeatureRow
              icon={ListOrdered}
              title="Places ranked by sun"
              description="Each place gets a sun score from 0 to 100."
            />
            <PlaceFeatureRow
              icon={CalendarRange}
              title="The best days to go"
              description="Compare days as well as places."
            />
            <PlaceFeatureRow
              icon={Bell}
              title="Watch places you like"
              description="Keep their forecasts together in one tab."
            />
          </div>
          <SuggestedDestinations />
          <p className="welcome-attribution">
            Weather by Open-Meteo · Places from GeoNames · Map © OpenStreetMap contributors
          </p>
        </div>
      </div>
      <Scrollbar />
    </>
  );
}
