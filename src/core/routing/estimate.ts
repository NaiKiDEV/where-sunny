/**
 * Offline drive-cost estimate for the trip solver (docs/plans/trip-solver.md).
 * The beam search prices thousands of candidate place pairs, and the OSRM demo
 * server may only be hit from explicit one-shot surfaces - never per candidate
 * (see ./osrm.ts) - so the search runs on a pure straight-line approximation and
 * the real route is fetched once, when the user accepts an itinerary. This is a
 * search heuristic, not a claim: callers hedge it ("about 2 h 40").
 *
 * CALIBRATION - 15 European pairs measured live against the OSRM demo server on
 * 2026-08-02 via `/route/v1/driving/{lon},{lat};{lon},{lat}?overview=false`
 * (lon,lat order - the classic trap), sorted by straight-line distance. Re-derive
 * by re-running those requests.
 *
 *   pair                terrain   straight  road  ratio  hours
 *   Amsterdam→Utrecht   flat            34    45   1.31   0.75
 *   Zurich→Lucerne      alpine          40    52   1.28   0.70
 *   Split→Šibenik       coastal         51    84   1.66   1.15
 *   Munich→Innsbruck    alpine          97   163   1.68   1.98
 *   Athens→Patras       coastal        177   212   1.20   2.50
 *   Lille→Rouen         flat           192   253   1.32   2.77
 *   Milan→Geneva        alpine         250   318   1.27   3.98
 *   Oslo→Gothenburg     nordic         255   294   1.15   3.62
 *   Zagreb→Split        coastal        259   410   1.58   4.51
 *   Brussels→Paris      flat           264   309   1.17   3.70
 *   Bergen→Oslo         fjord          305   462   1.52   7.77
 *   Barcelona→Madrid    plateau        505   621   1.23   6.87
 *   Berlin→Vienna       flat/hill      524   678   1.30   7.45
 *   Venice→Dubrovnik    coastal        556   836   1.50  10.08
 *   Paris→Munich        flat/hill      684   832   1.22   8.64
 *
 * Detour ratio spread: min 1.15, median 1.30, mean 1.36, distance-weighted 1.33,
 * max 1.68. Dividing the inflated distance by the measured durations gives
 * 79.4 km/h (mean), 81.8 (median), 82.0 (distance-weighted).
 *
 * WHERE THIS IS WORST, as drive-minute error against the table above:
 * - Indented coast and fjord under-estimate hardest: Bergen→Oslo -36%,
 *   Split→Šibenik -28%. Straight lines cross water, roads go round, and the
 *   roads that go round are slow. Zagreb→Split (-7%) and Venice→Dubrovnik (-10%)
 *   look respectable only because two errors cancel - the distance is under by
 *   15-20% while the real road is fast motorway at ~85-91 km/h.
 * - Alpine passes under-estimate: Munich→Innsbruck -20%.
 * - Short hops under-estimate: Amsterdam→Utrecht -26%. Below ~50 km the drive is
 *   mostly urban and 80 km/h is a motorway number.
 * - Long motorway legs over-estimate: Paris→Munich +29%, Barcelona→Madrid +19%,
 *   where sustained real speed is 90-96 km/h.
 * Median error is +2% and 14 of 15 pairs land within 30%, so downstream copy has
 * to stay vague enough to survive a 30% miss.
 */
import { haversineKm } from '../geo';
import type { LatLon } from '../types';

const MINUTES_PER_HOUR = 60;

/**
 * Detour index applied to the great-circle distance. 1.3 is the measured median
 * above and coincides with the standard literature value for road networks.
 * Must stay ≥ 1: a road is never shorter than the great circle, and the solver
 * leans on this estimate never dipping below the crow-flies distance.
 */
export const ROAD_FACTOR: number = 1.3;

/**
 * Effective speed over the inflated distance - not a motorway cruise figure. 80
 * is the round value inside the measured 79.4-82.0 band, leaning slow on
 * purpose: a solver that over-states drive time proposes itineraries that
 * actually fit the day.
 */
export const ESTIMATED_KMH: number = 80;

/** Straight-line distance inflated by ROAD_FACTOR — approximate road distance. */
export function estimatedDriveKm(a: LatLon, b: LatLon): number {
  return haversineKm(a, b) * ROAD_FACTOR;
}

/**
 * Approximate driving minutes between two points. Left unrounded: this is a
 * search cost, and whole-minute buckets would create ties the beam search then
 * has to break arbitrarily. Rounding for display is the formatter's job.
 */
export function estimatedDriveMinutes(a: LatLon, b: LatLon): number {
  return (estimatedDriveKm(a, b) / ESTIMATED_KMH) * MINUTES_PER_HOUR;
}
