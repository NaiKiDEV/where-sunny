export interface LatLon {
  lat: number;
  lon: number;
}

export interface Origin extends LatLon {
  label: string;
}

export type PlaceKind = 'city' | 'pin' | 'home' | 'airport';

export interface AirportMeta {
  iata: string;
  icao: string;
  region: string;
  municipality: string;
  home?: string;
  wiki?: string;
  large: boolean;
  runways?: number;
  longestRunwayM?: number;
}

export interface Place extends LatLon {
  key: string;
  kind: PlaceKind;
  name: string;
  country: string;
  countryCode?: string;
  population: number;
  admin1?: string;
  elevation?: number;
  airport?: AirportMeta;
}

export interface DayForecast {
  date: string;
  sunshineDuration: number;
  daylightDuration: number;
  cloudCoverMean: number;
  precipProbMax: number;
  tempMax: number;
  tempMin: number;
  weatherCode: number;
  apparentTempMax?: number;
  apparentTempMin?: number;
  uvIndexMax?: number;
  windMax?: number;
  precipSum?: number;
  precipHours?: number;
  snowfallSum?: number;
  snowDepthMax?: number;
  sunrise?: string;
  sunset?: string;
}

export interface PlaceForecast {
  days: DayForecast[];
  timezone: string;
  utcOffsetSeconds?: number;
}

export interface ScoredDay extends DayForecast {
  score: number;
}

export interface Candidate {
  place: Place;
  distanceKm: number;
}

export interface ScoredPlace extends Candidate {
  days: ScoredDay[];
  windowDays: ScoredDay[];
  best: ScoredDay;
  score: number;
}

export type TierId = 'nearby' | 'day' | 'getaway' | 'flight';
export type WindowId = 'today' | 'tomorrow' | 'weekend' | 'week';
