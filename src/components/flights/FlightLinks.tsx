import { useState } from 'react';
import { Plane } from 'lucide-react';
import { MAX_FLIGHT_AIRPORT_KM, nearestFlightAirport } from '../../core/airports/nearest';
import type { Airport } from '../../core/airports/types';
import type { DateRange } from '../../core/dates/range';
import { buildFlightLinks, type FlightLink } from '../../core/flights/flightLinks';
import { GROUND_LINK_MAX_KM, buildRome2RioLink } from '../../core/flights/groundLinks';
import { haversineKm } from '../../core/geo';
import type { Place } from '../../core/types';
import { useAirports } from '../../hooks/useAirports';
import { formatDistance, formatWeekendDate } from '../../lib/format';
import { useAppStore } from '../../state/store';
import { AirportPicker, FlightProviderLinks, RouteEnd, type Endpoint } from './RouteControls';

type PickerTarget = 'origin' | 'destination';

export function FlightLinks({ place, range }: { place: Place; range: DateRange }) {
  const origin = useAppStore((s) => s.origin);
  const flightOriginAirport = useAppStore((s) => s.flightOriginAirport);
  const setFlightOriginAirport = useAppStore((s) => s.setFlightOriginAirport);
  const currency = useAppStore((s) => s.currency);
  const system = useAppStore((s) => s.unitSystem);
  const { airports } = useAirports();

  const [picking, setPicking] = useState<PickerTarget | null>(null);
  const [destChoice, setDestChoice] = useState<{ placeKey: string; airport: Airport } | null>(null);

  if (!origin) return null;
  const destOverride = destChoice?.placeKey === place.key ? destChoice.airport : null;

  let originEnd: Endpoint;
  if (flightOriginAirport) {
    originEnd = { code: flightOriginAirport.iata, label: flightOriginAirport.name };
  } else {
    const nearest = nearestFlightAirport(origin, airports);
    originEnd = nearest
      ? {
          code: nearest.airport.iata,
          label: nearest.airport.name,
          note: `${formatDistance(nearest.distanceKm, system)} from ${origin.label}`,
        }
      : { label: origin.label };
  }

  let destEnd: Endpoint;
  if (destOverride) {
    destEnd = { code: destOverride.iata, label: destOverride.name };
  } else if (place.airport?.iata) {
    destEnd = { code: place.airport.iata, label: place.name };
  } else {
    const nearest = nearestFlightAirport(place, airports);
    destEnd = nearest
      ? {
          code: nearest.airport.iata,
          label: nearest.airport.name,
          note: `${formatDistance(nearest.distanceKm, system)} from ${place.name}`,
        }
      : { label: place.name };
  }

  const sameAirport = originEnd.code !== undefined && originEnd.code === destEnd.code;
  const returnDate = range.end > range.start ? range.end : null;
  let links: FlightLink[] = [];
  if (!sameAirport) {
    try {
      links = buildFlightLinks({
        origin: originEnd.code ?? origin.label,
        destination: destEnd.code ?? place.name,
        departDate: range.start,
        currency,
        ...(returnDate ? { returnDate } : {}),
      });
    } catch {
      links = [];
    }
  }

  let groundUrl: string | null = null;
  if (haversineKm(origin, place) < GROUND_LINK_MAX_KM) {
    try {
      groundUrl = buildRome2RioLink(origin.label, place.name);
    } catch {
      groundUrl = null;
    }
  }

  const selectAirport = (airport: Airport | null) => {
    if (picking === 'origin') setFlightOriginAirport(airport);
    else setDestChoice(airport ? { placeKey: place.key, airport } : null);
    setPicking(null);
  };

  return (
    <div className="flight-links">
      <div className="flight-links-head">
        <Plane size={15} strokeWidth={2} aria-hidden />
        <span>
          {returnDate
            ? `Flights · ${formatWeekendDate(range.start)} - ${formatWeekendDate(returnDate)}`
            : `Flights · departing ${formatWeekendDate(range.start)}`}
        </span>
      </div>
      <div className="flight-route divided-list">
        <RouteEnd
          side="From"
          end={originEnd}
          open={picking === 'origin'}
          onToggle={() => setPicking(picking === 'origin' ? null : 'origin')}
        >
          <AirportPicker
            airports={airports}
            placeholder="Search departure airport..."
            allowAuto={flightOriginAirport !== null}
            onSelect={selectAirport}
            onClose={() => setPicking(null)}
          />
        </RouteEnd>
        <RouteEnd
          side="To"
          end={destEnd}
          open={picking === 'destination'}
          onToggle={() => setPicking(picking === 'destination' ? null : 'destination')}
        >
          <AirportPicker
            airports={airports}
            placeholder="Search arrival airport..."
            allowAuto={destOverride !== null}
            onSelect={selectAirport}
            onClose={() => setPicking(null)}
          />
        </RouteEnd>
      </div>
      {sameAirport ? (
        <>
          {groundUrl !== null && (
            <div className="flight-provider-links">
              <GroundTransportLink url={groundUrl} />
            </div>
          )}
          <p className="flight-links-note">
            This is your departure airport. Pick a different arrival airport.
          </p>
        </>
      ) : (
        (links.length > 0 || groundUrl !== null) && (
          <div className="flight-provider-links">
            <FlightProviderLinks links={links} />
            {groundUrl !== null && <GroundTransportLink url={groundUrl} />}
          </div>
        )
      )}
      {!sameAirport && (!originEnd.code || !destEnd.code) && (
        <p className="flight-links-note">
          No airport with scheduled flights within {formatDistance(MAX_FLIGHT_AIRPORT_KM, system)} -
          Google searches by place name instead.
        </p>
      )}
    </div>
  );
}

export function GroundTransportLink({ url }: { url: string }) {
  return (
    <a
      className="airport-link airport-link--ground"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      Trains, buses & ferries ↗
    </a>
  );
}
