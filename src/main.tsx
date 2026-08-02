import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/map.css';
import './styles/panel.css';
import './styles/widgets.css';
import './styles/about-place.css';
import './styles/air-quality.css';
import './styles/best-window.css';
import './styles/climate-profile.css';
import './styles/date-range.css';
import './styles/detail-section.css';
import './styles/intrip.css';
import './styles/night-sky.css';
import './styles/outlook-strip.css';
import './styles/practical-info.css';
import './styles/ranked-windows.css';
import './styles/sea-conditions.css';
import './styles/snow-note.css';
import './styles/stay-links.css';
import './styles/trip-directions.css';
import './styles/trip-suggestions.css';
import './styles/watchlist.css';
import App from './app/App';
import { AppProviders } from './app/providers';
import { registerServiceWorker } from './lib/pwa';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
);

registerServiceWorker();
