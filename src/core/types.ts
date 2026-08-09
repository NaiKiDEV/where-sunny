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
  date: string; // YYYY-MM-DD, aggregated on the requester's calendar (see openMeteo.ts systemTimeZone)
  sunshineDuration: number; // seconds
  daylightDuration: number; // seconds
  cloudCoverMean: number; // 0–100
  precipProbMax: number; // 0–100
  tempMax: number; // °C
  tempMin: number; // °C
  weatherCode: number; // WMO code
  
  apparentTempMax?: number; // °C, "feels like" daily max (wind + humidity adjusted)
  apparentTempMin?: number; // °C
  uvIndexMax?: number; // 0–11+ UV index, peak of day
  windMax?: number; // km/h, max 10 m wind speed
  
  
  precipSum?: number; // mm, total precipitation over the day
  precipHours?: number; // hours of the day with measurable precipitation
  
  snowfallSum?: number; // cm, daily snowfall total
  snowDepthMax?: number; // m, daily max snow depth on the ground
  
  
  sunrise?: string;
  sunset?: string;
}


export interface PlaceForecast {
  days: DayForecast[];
  
  timezone: string;
  
  utcOffsetSeconds?: number;
}

export interface ScoredDay extends DayForecast {
  score: number; // 0–100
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
