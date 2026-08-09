import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';




import '@fontsource-variable/fraunces/wght.css';
import '@fontsource-variable/inter-tight/wght.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/map.css';
import './styles/panel.css';
import './styles/widgets.css';
import './styles/about-place.css';
import './styles/app-nav.css';
import './styles/air-quality.css';
import './styles/best-window.css';
import './styles/climate-profile.css';
import './styles/date-range.css';
import './styles/detail-hero.css';
import './styles/detail-section.css';
import './styles/intrip.css';
import './styles/night-sky.css';
import './styles/practical-info.css';
import './styles/ranked-windows.css';
import './styles/sea-conditions.css';
import './styles/snow-note.css';
import './styles/stay-links.css';
import './styles/trip-directions.css';
import './styles/trip-suggestions.css';
import './styles/watching-view.css';
import './styles/watchlist.css';
import './styles/you-view.css';


import './styles/ui/button-ghost.css';
import './styles/ui/calendar-date-row.css';
import './styles/ui/chip.css';
import './styles/ui/compare-bar-row.css';
import './styles/ui/date-preset-row.css';
import './styles/ui/day-cell.css';
import './styles/ui/detail-fact-row.css';
import './styles/ui/disclosure-row.css';
import './styles/ui/fullscreen-view.css';
import './styles/ui/hero-card.css';
import './styles/ui/icon-button.css';
import './styles/ui/icon-well.css';
import './styles/ui/inset-note.css';
import './styles/ui/overlay-popover.css';
import './styles/ui/place-feature-row.css';
import './styles/ui/place-row.css';
import './styles/ui/range-ladder.css';
import './styles/ui/recent-place-chip.css';
import './styles/ui/score-headline.css';
import './styles/ui/score-seal.css';
import './styles/ui/screen-header.css';
import './styles/ui/search-field.css';
import './styles/ui/search-match-row.css';
import './styles/ui/section-label.css';
import './styles/ui/setting-row.css';
import './styles/ui/stat-pair.css';
import './styles/ui/stop-card.css';
import './styles/ui/suggestion-card.css';
import './styles/ui/sun-bar.css';
import './styles/ui/sun-hour-strip.css';
import './styles/ui/tab-bar.css';
import './styles/ui/trip-card.css';
import './styles/ui/week-day-column.css';
import App from './app/App';
import { AppProviders } from './app/providers';
import { applyAppearance, watchSystemAppearance } from './lib/appearance';
import { registerServiceWorker } from './lib/pwa';
import { useAppStore } from './state/store';




applyAppearance(useAppStore.getState().appearance);



let lastAppearance = useAppStore.getState().appearance;
useAppStore.subscribe((state) => {
  if (state.appearance === lastAppearance) return;
  lastAppearance = state.appearance;
  applyAppearance(state.appearance);
});

watchSystemAppearance(() => useAppStore.getState().appearance);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
);

registerServiceWorker();
