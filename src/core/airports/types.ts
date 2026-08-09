import type { AirportMeta, LatLon, Place } from '../types';

export interface Airport extends LatLon, AirportMeta {
  key: string;
  name: string;
  country: string;
  elevation?: number;
}

export function airportToPlace(airport: Airport): Place {
  const { key, name, country, lat, lon, elevation } = airport;
  const { iata, icao, region, municipality, home, wiki, large, runways, longestRunwayM } = airport;
  const place: Place = {
    key,
    kind: 'airport',
    name,
    country,
    lat,
    lon,
    population: 0,
    airport: { iata, icao, region, municipality, home, wiki, large, runways, longestRunwayM },
  };
  if (elevation !== undefined) place.elevation = elevation;
  return place;
}
