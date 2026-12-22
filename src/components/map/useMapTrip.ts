import { orderedStops, type Trip } from '../../core/trip/trip';
import type { LatLon } from '../../core/types';
import { useActiveTrip, useInTripTrip } from '../../hooks/useActiveTrip';
import { useBannedFilter } from '../../hooks/useBannedFilter';
import { useTripPlan } from '../../hooks/useTripPlan';
import { useAppStore } from '../../state/store';
import type { TripStopPoint } from './tripStopsLayer';

interface MapTrip {
  chain: LatLon[];
  previewStops: TripStopPoint[];
  previewChain: LatLon[];
}

function toLatLon({ lat, lon }: LatLon): LatLon {
  return { lat, lon };
}

export function useMapTrip(): MapTrip {
  const editedTrip = useActiveTrip();
  const inTripTrip = useInTripTrip();
  const origin = useAppStore((s) => s.origin);
  const inTripActive = useAppStore((s) => s.inTripActive);
  const suggestion = useAppStore((s) =>
    s.suggestOpen && !s.inTripActive ? s.suggestPreview : null,
  );
  const isLoop = useAppStore((s) => s.suggestParams.shape === 'loop');
  const isEditing = useAppStore((s) => s.tab === 'trips' && s.itineraryOpen && !s.inTripActive);
  const { isBanned } = useBannedFilter();

  const previewTrip = isEditing && !suggestion ? editedTrip : null;
  const { byKey: stopInsights } = useTripPlan(previewTrip);

  const tripChain = (trip: Trip): LatLon[] => [
    ...(trip.origin ? [toLatLon(trip.origin)] : []),
    ...orderedStops(trip)
      .filter((stop) => !isBanned(stop.place))
      .map((stop) => toLatLon(stop.place)),
  ];

  if (inTripActive) {
    return { chain: inTripTrip ? tripChain(inTripTrip) : [], previewStops: [], previewChain: [] };
  }

  if (suggestion) {
    const start = origin ? [toLatLon(origin)] : [];
    const chain = [
      ...start,
      ...suggestion.stops.map((stop) => toLatLon(stop.place)),
      ...(isLoop ? start : []),
    ];
    const previewStops = suggestion.stops.map((stop) => ({
      key: stop.placeKey,
      name: stop.place.name,
      lat: stop.place.lat,
      lon: stop.place.lon,
      score: Math.round(stop.avgScore),
    }));
    return { chain, previewStops, previewChain: chain };
  }

  if (!previewTrip) return { chain: [], previewStops: [], previewChain: [] };

  const chain = tripChain(previewTrip);
  const previewStops = orderedStops(previewTrip)
    .filter((stop) => !isBanned(stop.place))
    .map((stop) => {
      const plan = stopInsights.get(stop.placeKey)?.plan;
      return {
        key: stop.placeKey,
        name: stop.place.name,
        lat: stop.place.lat,
        lon: stop.place.lon,
        score: plan?.forecast && !plan.beyondHorizon ? plan.forecast.score : null,
      };
    });
  return { chain, previewStops, previewChain: chain };
}
