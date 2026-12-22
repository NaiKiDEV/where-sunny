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
    detail: 'Forecasts, air quality, pollen, sea conditions, climate history and place search.',
  },
  {
    icon: MapPin,
    name: 'GeoNames',
    detail: 'Cities and towns.',
  },
  {
    icon: Plane,
    name: 'OurAirports',
    detail: 'Airports, codes and runways.',
  },
  {
    icon: Map,
    name: 'OpenStreetMap',
    detail: 'Base map.',
  },
  {
    icon: CloudRain,
    name: 'RainViewer',
    detail: 'Live rain radar.',
  },
  {
    icon: Route,
    name: 'OSRM',
    detail: 'Driving routes, distances and times.',
  },
  {
    icon: BookOpen,
    name: 'Wikipedia & Wikivoyage',
    detail: 'Place introductions and nearby sights.',
  },
  {
    icon: CalendarDays,
    name: 'Nager.Date',
    detail: 'Public holidays.',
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
        Everything in Where Sunny comes from free public sources.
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
