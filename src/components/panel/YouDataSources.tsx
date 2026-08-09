import { BookOpen, CalendarDays, CloudRain, CloudSun, Map, MapPin, Plane, Route } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { ChevronLeft } from 'lucide-react';
import { ScreenHeader } from '../ui/ScreenHeader';

interface DataSource {
  icon: LucideIcon;
  name: string;
  detail: string;
}

interface YouDataSourcesProps {
  onBack: () => void;
}

const DATA_SOURCES: DataSource[] = [
  {
    icon: CloudSun,
    name: 'Open-Meteo',
    detail: 'Forecasts, hourly detail, air quality and pollen, sea conditions and tides, historical climate, and place search.',
  },
  {
    icon: MapPin,
    name: 'GeoNames',
    detail: 'The bundled list of places you browse and score.',
  },
  {
    icon: Plane,
    name: 'OurAirports',
    detail: 'The bundled airport dataset - codes, runways, and elevation.',
  },
  {
    icon: Map,
    name: 'OpenStreetMap',
    detail: 'The base map.',
  },
  {
    icon: CloudRain,
    name: 'RainViewer',
    detail: 'The live rain radar overlay.',
  },
  {
    icon: Route,
    name: 'OSRM',
    detail: 'Driving route distance and time estimates.',
  },
  {
    icon: BookOpen,
    name: 'Wikipedia & Wikivoyage',
    detail: 'Nearby points of interest and destination intros.',
  },
  {
    icon: CalendarDays,
    name: 'Nager.Date',
    detail: 'Public holiday dates.',
  },
];

export function YouDataSources({ onBack }: YouDataSourcesProps) {
  return (
    <div className="you-detail">
      <header className="panel-sticky-header">
        <div className="panel-title-row">
          <button type="button" className="back-button" onClick={onBack} aria-label="Back to You">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <ScreenHeader title="Where the data comes from" className="you-detail-header-block" />
        </div>
      </header>
      <p className="you-source-lede">
        Where Sunny runs no servers of its own - every number, place, and map tile below comes from a
        free, key-less public source.
      </p>
      <div className="you-group-card">
        {DATA_SOURCES.map((source) => (
          <div className="you-source-row" key={source.name}>
            <source.icon className="you-source-icon" size={18} strokeWidth={2} aria-hidden />
            <span className="you-source-body">
              <span className="you-source-name">{source.name}</span>
              <span className="you-source-detail">{source.detail}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
