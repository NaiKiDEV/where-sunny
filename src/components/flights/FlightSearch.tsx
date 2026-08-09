import { useState } from "react";
import { CalendarDays } from 'lucide-react';
import { nearestFlightAirport } from "../../core/airports/nearest";
import type { Airport } from "../../core/airports/types";
import {
  buildFlightLinks,
  type FlightLink,
} from "../../core/flights/flightLinks";
import { buildRome2RioLink } from '../../core/flights/groundLinks';
import { GroundTransportLink } from './FlightLinks';
import { useAirports } from "../../hooks/useAirports";
import { useTravelDates } from '../../hooks/useTravelDates';
import { formatDistance } from "../../lib/format";
import { useAppStore } from "../../state/store";
import { SectionLabel } from '../ui/SectionLabel';
import {
  AirportPicker,
  FlightProviderLinks,
  RouteEnd,
  type Endpoint,
} from "./RouteControls";

type PickerTarget = "origin" | "destination";

/** Local calendar date as ISO `YYYY-MM-DD` (flight searches are date-only). */
function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Standalone flight search for the search dialog: pick both route ends
 * (departure defaults to the same airport suggestion the detail view uses),
 * choose dates, get provider deep-links. Return date is optional = one-way.
 */
export function FlightSearch() {
  const origin = useAppStore((s) => s.origin);
  const flightOriginAirport = useAppStore((s) => s.flightOriginAirport);
  const setFlightOriginAirport = useAppStore((s) => s.setFlightOriginAirport);
  const currency = useAppStore((s) => s.currency);
  const system = useAppStore((s) => s.unitSystem);
  const timeWindow = useAppStore((s) => s.timeWindow);
  const { airports, isLoading } = useAirports();

  const [picking, setPicking] = useState<PickerTarget | null>(null);
  const [destination, setDestination] = useState<Airport | null>(null);
  // Seeded from the travel span the rest of the app is working to, so the
  // planner opens on the user's dates instead of today. Both stay editable -
  // this surface is for pricing a route, not for setting the trip.
  const { range } = useTravelDates(timeWindow);
  const [departDate, setDepartDate] = useState(range.start);
  const [returnDate, setReturnDate] = useState(range.end > range.start ? range.end : '');

  // Departure suggestion mirrors FlightLinks: the user's picked airport wins,
  // else the nearest one to the starting point; without an origin the user
  // simply picks by search.
  let originEnd: Endpoint | null = null;
  if (flightOriginAirport) {
    originEnd = {
      code: flightOriginAirport.iata,
      label: flightOriginAirport.name,
    };
  } else if (origin) {
    const nearest = nearestFlightAirport(origin, airports);
    if (nearest) {
      originEnd = {
        code: nearest.airport.iata,
        label: nearest.airport.name,
        note: `${formatDistance(nearest.distanceKm, system)} from ${origin.label}`,
      };
    }
  }

  const destEnd: Endpoint | null = destination
    ? { code: destination.iata, label: destination.name }
    : null;

  const sameAirport =
    originEnd?.code !== undefined &&
    destEnd?.code !== undefined &&
    originEnd.code === destEnd.code;
  const isReturnInvalid = returnDate !== "" && returnDate < departDate;

  let links: FlightLink[] = [];
  if (
    originEnd?.code &&
    destEnd?.code &&
    !sameAirport &&
    departDate &&
    !isReturnInvalid
  ) {
    try {
      links = buildFlightLinks({
        origin: originEnd.code,
        destination: destEnd.code,
        departDate,
        currency,
        ...(returnDate ? { returnDate } : {}),
      });
    } catch {
      // Guards above make this unreachable; an empty row beats a crash.
      links = [];
    }
  }

  // The user explicitly opened a route planner, so the ground option shows at
  // any distance once both ends are chosen. Rome2Rio routes by display name.
  let groundUrl: string | null = null;
  if (originEnd && destEnd && !sameAirport) {
    try {
      groundUrl = buildRome2RioLink(originEnd.label, destEnd.label);
    } catch {
      // Only reachable when a label is somehow blank; no link beats a crash.
      groundUrl = null;
    }
  }

  const selectAirport = (airport: Airport | null) => {
    if (picking === "origin") setFlightOriginAirport(airport);
    else setDestination(airport);
    setPicking(null);
  };

  return (
    <div className="flight-search">
      {/* Design nodes p1CorO / dVp1N: the tab's two blocks each carry a Section
          Label, the same micro-heading every other list on the search screen
          uses, with the qualifier the design writes in its meta slot. */}
      <SectionLabel text="Route" meta="one way or return" />
      <div className="flight-route">
        <RouteEnd
          side="From"
          end={originEnd}
          onChange={() => setPicking(picking === "origin" ? null : "origin")}
        />
        <RouteEnd
          side="To"
          end={destEnd}
          onChange={() =>
            setPicking(picking === "destination" ? null : "destination")
          }
        />
      </div>
      {picking && (
        <AirportPicker
          airports={airports}
          placeholder={
            picking === "origin"
              ? "Search departure airport…"
              : "Search arrival airport…"
          }
          allowAuto={picking === "origin" && flightOriginAirport !== null}
          onSelect={selectAirport}
          onClose={() => setPicking(null)}
        />
      )}
      {/* Design nodes aOHVg / Ein6m: caps label over a filled box carrying a
          calendar glyph and the date. The glyph lives beside a real
          `type="date"` input rather than replacing it - the platform picker is
          the whole point of the control. */}
      <div className="flight-search-dates">
        <label className="flight-search-date">
          Depart
          <span className="flight-date-box">
            <CalendarDays className="flight-date-box-icon" size={15} strokeWidth={2} aria-hidden />
            <input
              type="date"
              value={departDate}
              min={todayIso()}
              onChange={(e) => setDepartDate(e.target.value)}
            />
          </span>
        </label>
        <label className="flight-search-date">
          <span>
            Return <span className="flight-search-optional">(optional)</span>
          </span>
          <span className="flight-date-box">
            <CalendarDays className="flight-date-box-icon" size={15} strokeWidth={2} aria-hidden />
            <input
              type="date"
              value={returnDate}
              min={departDate}
              onChange={(e) => setReturnDate(e.target.value)}
            />
          </span>
        </label>
      </div>
      {isLoading && <p className="flight-links-note">Loading airport list…</p>}
      {sameAirport && (
        <p className="flight-links-note">
          Departure and arrival are the same airport.
        </p>
      )}
      {isReturnInvalid && (
        <p className="flight-links-note">
          The return date is before the departure.
        </p>
      )}
      {links.length > 0 || groundUrl !== null ? (
        <>
          <SectionLabel text="Compare prices" meta="opens in a new tab" />
          {/* Renders its own .flight-provider-links row - no wrapper needed. */}
          <FlightProviderLinks links={links} />
          {/* Its own row below the provider pills (design node SaqV6), not a
              fourth chip in them - it is the alternative to flying. */}
          {groundUrl !== null && (
            <div className="flight-ground-link">
              <GroundTransportLink url={groundUrl} />
            </div>
          )}
        </>
      ) : (
        !isLoading &&
        !sameAirport &&
        !isReturnInvalid && (
          <p className="flight-links-note">
            Pick both airports to compare live prices on Google Flights,
            Skyscanner, and Kayak.
          </p>
        )
      )}
    </div>
  );
}
