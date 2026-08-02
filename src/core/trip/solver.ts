/**
 * The trip solver - the counterpart to the trip cart.
 *
 * The cart is the right tool when you already know where you want to go. This
 * answers the other question: "I have these dates and this much patience for
 * driving, tell me where to go." It is a pure search over scores the finder has
 * already fetched, so a solve costs no network requests at all, and its output
 * drops into the ordinary editable `Trip` structure (docs/plans/trip-solver.md).
 *
 * Two properties matter more here than the itineraries themselves:
 *
 * 1. **It is allowed to decline.** A stay whose mean score is below
 *    MIN_AVG_SCORE is not a legal block, and a whole itinerary that fails to
 *    beat staying at home by a real margin is dropped. An empty `suggestions`
 *    with a `declineReason` is the correct answer to a grey fortnight. The
 *    finder already refuses to make consolation picks; a trip generator that
 *    always produced a trip would be the loudest possible contradiction of it.
 * 2. **It is deterministic.** Every comparison ends in a total, transitive
 *    order with a stable tiebreak on place key, exactly as
 *    `preferLongerThenSunnierThenEarlier` does in windowSearch.ts. Identical
 *    input must give an identical itinerary, or the suggestion list shuffles
 *    under the user between renders.
 *
 * Shape of the search: consecutive *blocks*, a place plus the number of
 * consecutive days spent there, chosen by a block DP with a beam. Distances are
 * estimates (core/routing/estimate.ts), never routed - see the plan's
 * "travel estimate, and its honesty problem" for why the copy must hedge.
 *
 * The three objectives differ by *constraint*, not by penalty weight - the
 * correction the phase-1 gate forced after both penalty-shaped objectives
 * collapsed on real data. See LEAST_DRIVING_DRIVE_FRACTION and
 * GO_FURTHER_FAR_FRACTION.
 *
 * Two of the constraints - "end up somewhere far" and "visit the stops I have
 * already chosen" - are the same shape: a bit the itinerary either has picked up
 * or has not, which it can never lose. They share one mechanism throughout, the
 * `progress` mask on a DP state: one dominance rule (`outranks`), one beam split
 * (`beamAt`) and one admission test at the end (`finish`). See ProgressPlan.
 */

import { haversineKm } from '../geo';
import { MIN_AVG_SCORE } from '../outlook/windowSearch';
import { estimatedDriveKm, estimatedDriveMinutes } from '../routing/estimate';
import type { Origin, Place } from '../types';

export type TripShape = 'one-way' | 'loop';
export type SuggestionKind = 'best-sun' | 'least-driving' | 'go-further';
export type DeclineReason = 'no-data' | 'no-reachable-places' | 'below-floor' | 'not-worth-leaving';

export interface SolverPlace {
  key: string;
  place: Place;
  /** Score per date, positionally aligned with SolverInput.dates. null = unscoreable. */
  scoreByDate: (number | null)[];
}

export interface SolverParams {
  maxDriveMinutesPerDay: number;
  shape: TripShape;
  /** Minimum consecutive days spent at any stop. */
  minNights: number;
  /**
   * Place keys the itinerary must visit. The 'fill out the rest of my trip'
   * direction: stops the user already chose are non-negotiable, and the solver
   * plans around them. Omitted or empty = unconstrained.
   *
   * All or nothing: a key the solver cannot honour - absent from `places`, or
   * more keys than MUST_INCLUDE_MAX_KEYS - declines the whole solve rather than
   * quietly answering a smaller question. Duplicates are ignored.
   */
  mustIncludeKeys?: string[];
}

export interface SolverInput {
  origin: Origin;
  /** The origin's own scores, positionally aligned with `dates` - the staying-home control. */
  originScoreByDate: (number | null)[];
  /** ISO YYYY-MM-DD, consecutive and ascending. */
  dates: string[];
  places: SolverPlace[];
  params: SolverParams;
}

export interface SuggestedStop {
  placeKey: string;
  place: Place;
  /** 1-based first day at this stop - matches TripStop.day in core/trip/trip.ts. */
  day: number;
  nights: number;
  avgScore: number;
  /** Estimated drive from the previous point (the origin, for the first stop). */
  estimatedMinutes: number;
  estimatedKm: number;
}

export interface Suggestion {
  kind: SuggestionKind;
  stops: SuggestedStop[];
  /** Mean score across every day of the range. */
  avgScore: number;
  totalEstimatedMinutes: number;
  totalEstimatedKm: number;
  /**
   * avgScore minus the staying-home average. Positive means it beat staying
   * home. Reads 0 when `stayingHomeAvg` is null - the comparison could not be
   * made, so the surface must key off `stayingHomeAvg`, not off this being 0.
   */
  vsStayingHome: number;
}

export interface SolverResult {
  /**
   * 0..3, in KIND_ORDER: the recommendation first, then the alternatives.
   * Not sorted by score - see withoutNearDuplicates. NEVER a consolation pick.
   */
  suggestions: Suggestion[];
  stayingHomeAvg: number | null;
  /** Set only when `suggestions` is empty. */
  declineReason: DeclineReason | null;
}

const MINUTES_PER_HOUR = 60;

/**
 * States carried from one day to the next.
 *
 * Measured over 16 days at 200: ~2 ms at the flight tier, ~4 ms at the getaway
 * tier, ~8 ms nearby, and ~60 ms at the worst realistic shape - the day tier's
 * 220 candidates inside 300 km, where a 4 h limit makes almost every pair a
 * legal hop. Main thread is fine and no worker is needed. If a future tier ever
 * blows that, this is the first lever, ahead of capping neighbour lists.
 */
const BEAM_WIDTH = 200;

/**
 * States carried from one day to the next in total, once an objective splits
 * its beam by progress class (see beamAt).
 *
 * Two classes at BEAM_WIDTH each is what 'go-further' has always cost, so this
 * is that spend held flat rather than a new budget: the classes share it out
 * instead of each taking a full beam. At exactly two classes the share works
 * out at BEAM_WIDTH again, which is why 'go-further' is untouched by this.
 *
 * It has to be a total. Live classes grow as 2^(pinned stops), so a full beam
 * each makes the search exponential in something the user types: measured on
 * the day tier's dense 220-candidate 4 h field, a full beam per class costs
 * 2.2 s at four pins and 4.6 s at six, against 459 ms and 819 ms sharing one.
 * Every itinerary in the benchmark is unchanged by the sharing.
 */
const BEAM_TOTAL_WIDTH = BEAM_WIDTH * 2;

/**
 * No progress class is squeezed below this, whatever the even share works out
 * at, and the total overruns rather than starve one.
 *
 * The classes that matter are the rare ones - a route that has taken in three
 * pinned towns is exactly the answer being asked for, and there are far fewer
 * of them than of routes that ignored all three. A class thinned to single
 * figures is the crowding-out failure re-created one level down.
 */
const MIN_CLASS_BEAM_WIDTH = 32;

/**
 * Score points charged per hour behind the wheel, by objective.
 *
 * A day at a stop contributes its 0-100 score, so these are directly
 * comparable. At 4, a two-hour hop costs 8 points - less than one extra day
 * somewhere ten points sunnier, so sun wins nearly every argument.
 */
const BEST_SUN_TRAVEL_WEIGHT = 4;

/**
 * 'least-driving' takes its character from a hard cap on total driving
 * (LEAST_DRIVING_DRIVE_FRACTION), not from this weight - the gate showed a
 * weight of any size cannot separate the two objectives once it is amortised
 * over a fortnight. Twice best-sun's is enough to settle which of two
 * near-equal itineraries *inside* the cap to prefer, and small enough that it
 * never becomes the thing doing the differentiating.
 */
const LEAST_DRIVING_TRAVEL_WEIGHT = 8;

/**
 * Fixed score cost of relocating, charged once per hop *after* the first.
 *
 * Leaving home is not optional; each further move is, and it costs a day's
 * texture that no distance term can express - pack, check out, travel with
 * luggage, check in, find your feet again. Without it the gate produced a
 * 74-minute detour to Brighton for a single night to gain 4 points, purely
 * because the marginal *distance* of routing via Brighton was near zero.
 *
 * CALIBRATED, not guessed: swept 0-80 over the three frozen gate scenarios x
 * 2 range lengths x 4 parameter sets. Every itinerary in all 24 solves is
 * *identical* for any value from 6 to 14, and both edges of that plateau are a
 * real judgement:
 *
 *   value  what changes
 *   0-1    London-Brighton for one night to gain 4 points, then on to Calais.
 *          Alpine 16 days: six stops, 19.3 h of driving, three consecutive
 *          one-night stands. Both are the defect this constant exists for.
 *   2-5    the one-nighters are gone, but Munich still relocates from
 *          Regensburg to Nuremberg for a 0.7-point gain on the range average.
 *   6-14   stable. 28 stops and 71.5 h of driving across the 24 solves.
 *   15+    Madrid stops going to Porto (83 against Madrid's 64) - a trip the
 *          gate specifically ruled correct. Genuine multi-stop gains die here.
 *
 * 10 is the middle of the plateau, four points clear of each edge. In units the
 * objective understands, it buys a move only if the new place is ~5 points
 * better for two days, or ~2.5 better for four.
 */
const MOVE_PENALTY_POINTS = 10;

/**
 * 'least-driving' is the best itinerary that drives at most this fraction of
 * what 'best-sun' drives.
 *
 * A hard constraint, because a penalty demonstrably cannot do this job: at the
 * gate, 17 of 18 non-declined solves returned 'least-driving' identical to
 * 'best-sun', since one extra hop spread over a fortnight is negligible against
 * any weight. Relative rather than absolute so it adapts to the trip: three
 * fifths of a one-hour hop and of a two-day drive are both meaningful cuts.
 *
 * CALIBRATED over the same 24 gate solves. A half - the obvious value, and the
 * one this was first written with - fires in 1 of 24, because it misses the
 * canonical case by 40 seconds: London-Calais estimates at 147 min, and
 * Brighton, the answer the card exists to give, at 74. Half of a figure whose
 * own error band is ±30% (core/routing/estimate.ts) is a cap tight enough to be
 * decided by estimator noise. 0.6 fires in 4 of 24 and produces the intended
 * card - Brighton at 75 for 1.2 h of driving against Calais at 81 for 2.5 h.
 * 0.7 loses the Alpine second answer again; 0.8 admits one scoring 56.
 *
 * Where no itinerary fits the cap there is simply no second answer, and
 * returning fewer than three suggestions is a valid outcome.
 */
const LEAST_DRIVING_DRIVE_FRACTION = 0.6;

/**
 * A stop counts as *far* when its straight-line distance from the origin sits
 * in the top this-much of the candidate set's [nearest, furthest] range, and
 * 'go-further' requires at least one such stop in the itinerary.
 *
 * A constraint on the *solution*, not on the candidate set. Restricting the
 * candidates was the original spec and it fired in 0 of 24 gate solves: the
 * places it removed were the very stepping stones needed to reach anywhere far
 * within a daily drive limit, so the objective had no legal path at all. The
 * full field stays available for routing; only the answer has to go somewhere.
 */
const GO_FURTHER_FAR_FRACTION = 0.5;

/**
 * How many `mustIncludeKeys` the solver honours; past this it declines.
 *
 * A bound is not optional. The required set rides in the DP state as a bitmask
 * and splits the beam by distinct mask, so an unbounded key list is an
 * unbounded search - a correctness hazard dressed as a cost one, since the
 * thing that gives way first is the beam, silently.
 *
 * CALIBRATED, 16 days, mean of 20 solves, after BEAM_TOTAL_WIDTH and
 * canStillQualify had flattened the exponential:
 *
 *   keys   getaway shape        day tier, dense
 *          (300 places, 3 h)    (220 inside 300 km, 4 h)
 *   none   21 ms                189 ms
 *   1      31                   280
 *   3      32                   354
 *   4      34                   459
 *   6      -  (declined)        819
 *
 * The right-hand column is the plan's worst realistic shape, made harsher still
 * by uniform-random scores that leave nearly every stay above the floor. Six
 * keys hold it under a second; the curve is near-linear by then, so the number
 * is a judgement about the question rather than a cliff edge.
 *
 * And the question agrees with it. This is "fill out the rest of my trip": at
 * the default two-night minimum a fortnight holds eight stops, so six pinned
 * ones leave the solver almost nothing to decide. Past that the user is not
 * asking what to add, they are asking what order to drive it in - which is the
 * cart's nearest-neighbour reorder, a tool that already exists.
 *
 * Exported so a caller holding the cart can say "too many pinned stops" in its
 * own words instead of reading it out of a decline reason.
 */
export const MUST_INCLUDE_MAX_KEYS: number = 6;

/**
 * Progress bit meaning "this itinerary has reached the outer half" - the whole
 * of 'go-further''s constraint. Bit 0, so must-include keys take 1..k and the
 * two constraints never collide inside the 31 bits a JS bitwise op has.
 */
const FAR_BIT = 1;

/**
 * Points a suggestion must add over staying at home before it is worth showing.
 *
 * A one- or two-point edge sits inside the noise of a 16-day forecast and of
 * the straight-line drive estimate the itinerary is built on; five is the
 * smallest gap that still reads as a real difference once both are rounded for
 * display. Below it the app would be proposing a drive for nothing.
 */
const MIN_GAIN_VS_STAYING_HOME = 5;

/**
 * Two suggestions sharing more than half of the weaker one's stops are the same
 * answer twice, and the weaker is dropped. One or two genuinely different
 * itineraries beat three near-identical ones.
 */
const MAX_SHARED_STOP_FRACTION = 0.5;

/** Final-tiebreak order of the three objectives. */
const KIND_ORDER: SuggestionKind[] = ['best-sun', 'least-driving', 'go-further'];

/** One legal leg: which place it lands on, and what it is estimated to cost. */
interface Hop {
  index: number;
  minutes: number;
  km: number;
}

interface Reach {
  /** Legal first hops out of the origin, ascending by place index. */
  fromOrigin: Hop[];
  /** Legal hops out of each place, ascending by place index. */
  neighbours: Hop[][];
  /** The hop home from each place, or null when the return leg is too long. */
  originHop: (Hop | null)[];
}

interface PlaceIndex {
  /** prefix[k] = total score over days [0, k); unscoreable days contribute 0. */
  prefix: Float64Array;
  /** 1 when the day carries a usable score. A 0 ends any block that would span it. */
  scoreable: Uint8Array;
}

/** The must-include set, resolved onto the candidate field once per solve. */
interface MustInclude {
  /** bitByPlace[i] = the bit a stop at place i collects; 0 for unpinned places. */
  bitByPlace: Int32Array | null;
  /** Every required bit. 0 when nothing was pinned. */
  mask: number;
}

/** No keys pinned: shared, so the common path allocates nothing at all. */
const NO_MUST_INCLUDE: MustInclude = { bitByPlace: null, mask: 0 };

interface SearchContext {
  dates: string[];
  places: SolverPlace[];
  indexes: PlaceIndex[];
  reach: Reach;
  minNights: number;
  shape: TripShape;
  required: MustInclude;
}

/**
 * The monotonic half of an objective's constraints: which bits a stop collects,
 * and which bits a finished itinerary is required to hold.
 *
 * 'go-further' and must-include both reduce to this. Keeping them in one mask
 * means a route that has to end up far *and* take in three chosen towns is not
 * a special case - it is one plan with four bits.
 */
interface ProgressPlan {
  /** Bits collected by stopping at each place. null = nothing to collect. */
  progressBits: Int32Array | null;
  /** Bits an itinerary must have collected to be a legal answer. 0 = anything goes. */
  requiredProgress: number;
}

/** What separates one objective from another: two constraints and a weight. */
interface Objective extends ProgressPlan {
  travelWeight: number;
  /** Non-null: a hard cap on the itinerary's whole estimated drive. */
  budgetMinutes: number | null;
}

/** How good an itinerary-so-far is, and what it spent getting there. */
interface Rank {
  /** Stops so far - with no revisits, also the number of places used up. */
  stops: number;
  /** The objective: score summed over every day minus the travel charged. */
  value: number;
  minutes: number;
  /** Constraint bits collected so far. Always 0 when `progressBits` is null. */
  progress: number;
}

/** One stay, plus a back-pointer to the stay before it. */
interface BlockState extends Rank {
  placeIndex: number;
  /** 0-based first day of this block. */
  startDay: number;
  nights: number;
  blockSum: number;
  /** Score summed over every day of the itinerary so far. */
  scoreSum: number;
  km: number;
  hopMinutes: number;
  hopKm: number;
  prev: BlockState | null;
}

interface FinishedRoute {
  state: BlockState;
  /** The leg home, for 'loop' only. */
  returnHop: Hop | null;
  value: number;
  totalMinutes: number;
  totalKm: number;
}

interface BeamRun {
  ctx: SearchContext;
  objective: Objective;
  /** open[day][i] = surviving itineraries ending at place i with `day` free next. */
  open: BlockState[][][];
  /** Whether any structurally valid block existed, whatever its mean - see BeamOutcome. */
  hasBlock: boolean;
}

interface BeamOutcome {
  route: FinishedRoute | null;
  /**
   * Separates "no block could be built at all" from "blocks existed but none
   * cleared the floor", the same distinction `hasCandidate` draws in
   * windowSearch.ts. Only the search knows which happened, and the two decline
   * for different reasons.
   */
  hasBlock: boolean;
  /** Whether any itinerary covered the range, before the loop constraint applied. */
  hasTerminal: boolean;
}

interface KindOutcome {
  kind: SuggestionKind;
  outcome: BeamOutcome;
}

/** What an objective that was never run reports - see runObjectives. */
const NOT_RUN: BeamOutcome = { route: null, hasBlock: false, hasTerminal: false };

export function solveTrip(input: SolverInput): SolverResult {
  const dayCount = input.dates.length;
  const stayingHomeAvg = meanOfScoreable(input.originScoreByDate, dayCount);
  if (dayCount === 0) return declined('no-data', stayingHomeAvg);

  const indexes = input.places.map((place) => buildPlaceIndex(place.scoreByDate, dayCount));
  if (indexes.length > 0 && indexes.every((index) => !index.scoreable.includes(1))) {
    return declined('no-data', stayingHomeAvg);
  }

  const required = resolveMustInclude(input.params.mustIncludeKeys, input.places);
  if (required === null) return declined('no-reachable-places', stayingHomeAvg);

  const maxDriveMinutes = Math.max(0, input.params.maxDriveMinutesPerDay);
  const reach = buildReach(input.origin, input.places, maxDriveMinutes);
  if (reach.fromOrigin.length === 0) return declined('no-reachable-places', stayingHomeAvg);

  const ctx: SearchContext = {
    dates: input.dates,
    places: input.places,
    indexes,
    reach,
    minNights: usableMinNights(input.params.minNights),
    shape: input.params.shape,
    required,
  };
  return collect(ctx, input.origin, stayingHomeAvg);
}

/**
 * Maps the pinned keys onto progress bits, or reports that the request cannot
 * be honoured - null, meaning decline.
 *
 * Declining is the whole point of the return type. The alternative is to honour
 * the subset it recognises, which hands back an itinerary silently missing a
 * stop the user explicitly chose: the trip *looks* answered, reads plausibly,
 * and is wrong in the one way the user cannot see. A saved trip can easily
 * carry a place the current tier or a banned-country filter has removed from
 * `places`, so this is a normal input, not a corrupt one - it just is not a
 * question this candidate set can answer.
 *
 * Over MUST_INCLUDE_MAX_KEYS declines on the same principle: honouring the
 * first few and discarding the rest is the same silent drop, only harder to
 * spot because most of the stops did survive.
 *
 * Both read as 'no-reachable-places', which is what they are from in here - a
 * required stop the search cannot get to. A caller holding the candidate set
 * and the cap can distinguish them before calling and say something sharper.
 */
function resolveMustInclude(keys: string[] | undefined, places: SolverPlace[]): MustInclude | null {
  if (keys === undefined || keys.length === 0) return NO_MUST_INCLUDE;
  const wanted = [...new Set(keys)];
  if (wanted.length > MUST_INCLUDE_MAX_KEYS) return null;

  const bitByPlace = new Int32Array(places.length);
  let mask = 0;
  for (let k = 0; k < wanted.length; k++) {
    const bit = 1 << (k + 1);
    let found = false;
    for (let i = 0; i < places.length; i++) {
      if (places[i].key !== wanted[k]) continue;
      bitByPlace[i] |= bit;
      found = true;
    }
    if (!found) return null;
    mask |= bit;
  }
  return { bitByPlace, mask };
}

/**
 * Turns the three objectives' routes into an answer. The two gates that can
 * empty the list - the staying-home margin and near-duplicate collapse - both
 * live here, so a decline reason is always decided in one place.
 */
function collect(ctx: SearchContext, origin: Origin, stayingHomeAvg: number | null): SolverResult {
  const outcomes = runObjectives(ctx, origin);

  const complete = outcomes.flatMap(({ kind, outcome }) =>
    outcome.route === null ? [] : [toSuggestion(kind, ctx, outcome.route, stayingHomeAvg)],
  );
  if (complete.length === 0) {
    const hasBlock = outcomes.some((entry) => entry.outcome.hasBlock);
    const hasTerminal = outcomes.some((entry) => entry.outcome.hasTerminal);
    return declined(emptySearchReason(hasBlock, hasTerminal), stayingHomeAvg);
  }

  const worthwhile = complete.filter(
    (s) => stayingHomeAvg === null || s.vsStayingHome >= MIN_GAIN_VS_STAYING_HOME,
  );
  if (worthwhile.length === 0) return declined('not-worth-leaving', stayingHomeAvg);

  const ranked = [...worthwhile].sort(preferSunnierThenShorterThenKind);
  return { suggestions: withoutNearDuplicates(ranked), stayingHomeAvg, declineReason: null };
}

/**
 * Runs the three objectives over one shared reachability table.
 *
 * **Order is load-bearing.** 'least-driving' is defined *relative to*
 * 'best-sun' - the best itinerary driving at most LEAST_DRIVING_DRIVE_FRACTION
 * of best-sun's total - so best-sun must be solved first and its total handed
 * in. When best-sun finds nothing there is no cap to derive and no point
 * searching: a strictly tighter constraint over the same field cannot succeed
 * where the unconstrained search failed. 'go-further' is independent of both.
 *
 * Must-include applies to all three. A pinned stop is the user's decision, not
 * one of the three characters, so every offer has to contain it - including the
 * one whose whole point is going somewhere distant.
 */
function runObjectives(ctx: SearchContext, origin: Origin): KindOutcome[] {
  const plain = progressPlan(ctx.required, null, ctx.places.length);
  const bestSun = search(ctx, {
    travelWeight: BEST_SUN_TRAVEL_WEIGHT,
    ...plain,
    budgetMinutes: null,
  });
  const leastDriving =
    bestSun.route === null
      ? NOT_RUN
      : search(ctx, {
          travelWeight: LEAST_DRIVING_TRAVEL_WEIGHT,
          ...plain,
          budgetMinutes: bestSun.route.totalMinutes * LEAST_DRIVING_DRIVE_FRACTION,
        });
  const goFurther = search(ctx, {
    travelWeight: BEST_SUN_TRAVEL_WEIGHT,
    ...progressPlan(ctx.required, outerHalfMask(origin, ctx.places), ctx.places.length),
    budgetMinutes: null,
  });

  return [
    { kind: 'best-sun', outcome: bestSun },
    { kind: 'least-driving', outcome: leastDriving },
    { kind: 'go-further', outcome: goFurther },
  ];
}

/** Folds an objective's own far constraint into the shared must-include bits. */
function progressPlan(
  required: MustInclude,
  farMask: Uint8Array | null,
  count: number,
): ProgressPlan {
  if (farMask === null) {
    return { progressBits: required.bitByPlace, requiredProgress: required.mask };
  }
  const bits = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const pinned = required.bitByPlace === null ? 0 : required.bitByPlace[i];
    bits[i] = pinned | (farMask[i] === 1 ? FAR_BIT : 0);
  }
  return { progressBits: bits, requiredProgress: required.mask | FAR_BIT };
}

/**
 * Why nothing came back when nothing was rejected downstream. A loop that found
 * itineraries but could not close any of them is genuinely a reach problem, not
 * a sunshine one, so it must not be reported as a floor failure.
 */
function emptySearchReason(hasBlock: boolean, hasTerminal: boolean): DeclineReason {
  if (!hasBlock) return 'no-data';
  return hasTerminal ? 'no-reachable-places' : 'below-floor';
}

function declined(reason: DeclineReason, stayingHomeAvg: number | null): SolverResult {
  return { suggestions: [], stayingHomeAvg, declineReason: reason };
}

function usableMinNights(requested: number): number {
  const floored = Math.floor(requested);
  return Number.isFinite(floored) && floored >= 1 ? floored : 1;
}

/**
 * The staying-home baseline, averaged over the days home can actually be
 * scored.
 *
 * Unlike a stop's block, this is a reference point rather than something the
 * user books, so partial data still yields a usable comparison. It errs the
 * safe way: a home forecast with missing days averages only its known ones, and
 * a baseline biased upwards makes the solver decline more often, never less.
 */
function meanOfScoreable(scores: (number | null)[], dayCount: number): number | null {
  let sum = 0;
  let count = 0;
  for (let day = 0; day < dayCount; day++) {
    const score = scores[day];
    if (typeof score !== 'number' || !Number.isFinite(score)) continue;
    sum += score;
    count += 1;
  }
  return count === 0 ? null : sum / count;
}

function buildPlaceIndex(scoreByDate: (number | null)[], dayCount: number): PlaceIndex {
  const prefix = new Float64Array(dayCount + 1);
  const scoreable = new Uint8Array(dayCount);
  for (let day = 0; day < dayCount; day++) {
    const raw = scoreByDate[day];
    const score = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
    scoreable[day] = score === null ? 0 : 1;
    prefix[day + 1] = prefix[day] + (score ?? 0);
  }
  return { prefix, scoreable };
}

/**
 * Every legal hop, measured once per solve and shared by all three objectives -
 * the quadratic step the plan calls out (~45k estimates at 300 candidates).
 *
 * The estimate is a function of straight-line distance and therefore symmetric,
 * so only the upper triangle is measured and each pair is mirrored. Pushing in
 * that order also leaves every neighbour list ascending by index, which is what
 * makes the search's expansion order - and so its output - reproducible.
 */
function buildReach(origin: Origin, places: SolverPlace[], maxMinutes: number): Reach {
  const count = places.length;
  const fromOrigin: Hop[] = [];
  const originHop = new Array<Hop | null>(count).fill(null);
  const neighbours: Hop[][] = Array.from({ length: count }, () => []);

  for (let i = 0; i < count; i++) {
    const here = places[i].place;
    const homeMinutes = estimatedDriveMinutes(origin, here);
    if (homeMinutes <= maxMinutes) {
      const hop: Hop = { index: i, minutes: homeMinutes, km: estimatedDriveKm(origin, here) };
      originHop[i] = hop;
      fromOrigin.push(hop);
    }
    for (let j = i + 1; j < count; j++) {
      const minutes = estimatedDriveMinutes(here, places[j].place);
      if (minutes > maxMinutes) continue;
      const km = estimatedDriveKm(here, places[j].place);
      neighbours[i].push({ index: j, minutes, km });
      neighbours[j].push({ index: i, minutes, km });
    }
  }
  return { fromOrigin, neighbours, originHop };
}

/** Which places sit in the outer half of the origin's candidate-distance range. */
function outerHalfMask(origin: Origin, places: SolverPlace[]): Uint8Array {
  const mask = new Uint8Array(places.length);
  if (places.length === 0) return mask;
  const distances = places.map((candidate) => haversineKm(origin, candidate.place));
  const nearest = Math.min(...distances);
  const furthest = Math.max(...distances);
  const cutoff = nearest + (furthest - nearest) * GO_FURTHER_FAR_FRACTION;
  for (let i = 0; i < distances.length; i++) {
    if (distances[i] >= cutoff) mask[i] = 1;
  }
  return mask;
}

function search(ctx: SearchContext, objective: Objective): BeamOutcome {
  const dayCount = ctx.dates.length;
  const run: BeamRun = {
    ctx,
    objective,
    open: Array.from({ length: dayCount + 1 }, () =>
      Array.from({ length: ctx.places.length }, (): BlockState[] => []),
    ),
    hasBlock: false,
  };

  expandFrom(run, null, 0);
  for (let day = 1; day < dayCount; day++) {
    for (const state of beamAt(run, day)) expandFrom(run, state, day);
  }
  return finish(run);
}

/**
 * The surviving states for a day, best first.
 *
 * A constrained objective gets a beam per progress class instead of one shared
 * beam. Every class has to stay alive: only a fully-qualified state can finish,
 * but the ones short of the mark are the stepping stones that get there, and
 * they are usually the *sunnier* - going far and taking in a town somebody
 * pinned both mean passing up the best weather for a while. One shared beam
 * lets the unencumbered states fill all 200 slots and every qualifying route
 * dies before it arrives, which is exactly the failure that killed 'go-further'
 * at the first gate.
 */
function beamAt(run: BeamRun, day: number): BlockState[] {
  const states = run.open[day].flat();
  states.sort((a, b) => preferState(a, b, run.ctx));
  if (run.objective.requiredProgress === 0) return capped(states, BEAM_WIDTH);

  const classes = new Map<number, BlockState[]>();
  for (const state of states) {
    const bucket = classes.get(state.progress);
    if (bucket === undefined) classes.set(state.progress, [state]);
    else bucket.push(state);
  }
  // Descending, so the order is fixed whatever order the classes appeared in.
  const masks = [...classes.keys()].sort((a, b) => b - a);
  const width = Math.max(MIN_CLASS_BEAM_WIDTH, Math.floor(BEAM_TOTAL_WIDTH / masks.length));
  return masks.flatMap((mask) => capped(classes.get(mask) as BlockState[], width));
}

function capped(states: BlockState[], width: number): BlockState[] {
  return states.length > width ? states.slice(0, width) : states;
}

function expandFrom(run: BeamRun, from: BlockState | null, day: number): void {
  const hops = from === null ? run.ctx.reach.fromOrigin : run.ctx.reach.neighbours[from.placeIndex];
  for (const hop of hops) {
    if (alreadyVisited(from, hop.index)) continue;
    addBlocks(run, from, day, hop);
  }
}

/**
 * Every stay this hop could support, from the shortest legal one up.
 *
 * The two rules that make an itinerary honest both live in this loop: a null
 * day is unscoreable rather than zero, so it ends the block instead of being
 * averaged into it (the same way a missing day breaks a window in
 * windowSearch.ts), and a stay averaging below MIN_AVG_SCORE is not a legal
 * block at all - the finder refuses to recommend that window, so the solver
 * must not offer it as a stop on the same days.
 */
function addBlocks(run: BeamRun, from: BlockState | null, day: number, hop: Hop): void {
  const { ctx, objective } = run;
  const index = ctx.indexes[hop.index];
  const maxNights = ctx.dates.length - day;
  const minutes = (from === null ? 0 : from.minutes) + hop.minutes;
  // Driving only accumulates, so a prefix over the cap can never come back under it.
  if (objective.budgetMinutes !== null && minutes > objective.budgetMinutes) return;

  const hopCost = objective.travelWeight * (hop.minutes / MINUTES_PER_HOUR);
  const baseValue = (from === null ? 0 : from.value - MOVE_PENALTY_POINTS) - hopCost;
  const stops = (from === null ? 0 : from.stops) + 1;
  const progress = progressAfter(objective.progressBits, from, hop.index);
  const budgeted = objective.budgetMinutes !== null;

  for (let nights = 1; nights <= maxNights; nights++) {
    if (index.scoreable[day + nights - 1] === 0) break;
    // Below the minimum only as the closing block, so a range too short to hold
    // one full stay is still solvable rather than silently unanswerable.
    if (nights < ctx.minNights && nights < maxNights) continue;

    const blockSum = index.prefix[day + nights] - index.prefix[day];
    run.hasBlock = true;
    if (blockSum / nights < MIN_AVG_SCORE) continue;

    const endDay = day + nights;
    if (!canStillQualify(run, progress, endDay)) continue;
    const rank: Rank = { stops, value: baseValue + blockSum, minutes, progress };
    const labels = run.open[endDay][hop.index];
    if (labels.some((label) => outranks(label, rank, budgeted))) continue;
    const state: BlockState = {
      ...rank,
      placeIndex: hop.index,
      startDay: day,
      nights,
      blockSum,
      scoreSum: (from === null ? 0 : from.scoreSum) + blockSum,
      km: (from === null ? 0 : from.km) + hop.km,
      hopMinutes: hop.minutes,
      hopKm: hop.km,
      prev: from,
    };
    keepLabel(labels, state, budgeted);
  }
}

/**
 * Whether the bits this itinerary is still missing could physically be
 * collected before the range runs out.
 *
 * Loss-free, and it pays for the whole must-include feature. Each missing
 * pinned place needs a stop of its own, all but the last at least `minNights`
 * long, so once the days left fall short the state cannot become an answer -
 * yet without this it still sits in a label set, still splits a beam class and
 * still gets expanded. Pruning it at birth is what keeps the label sets from
 * growing as 2^k across the back half of the range.
 *
 * The final day is exempt so those states survive to be counted as terminals in
 * finish() - the evidence that separates "could not reach everything asked for"
 * from "could not build a trip at all".
 */
function canStillQualify(run: BeamRun, progress: number, endDay: number): boolean {
  const missing = run.objective.requiredProgress & ~progress;
  if (missing === 0) return true;
  const left = run.ctx.dates.length - endDay;
  if (left === 0) return true;

  // A far place may itself be one of the pinned ones, so the two needs overlap.
  const pins = bitCount(missing & ~FAR_BIT);
  const stopsNeeded = Math.max(pins, (missing & FAR_BIT) === 0 ? 0 : 1);
  return left >= (stopsNeeded - 1) * run.ctx.minNights + 1;
}

function bitCount(mask: number): number {
  let rest = mask;
  let count = 0;
  while (rest !== 0) {
    rest &= rest - 1;
    count += 1;
  }
  return count;
}

/** Progress only accumulates: a bit the itinerary has collected is never lost. */
function progressAfter(
  bits: Int32Array | null,
  from: BlockState | null,
  placeIndex: number,
): number {
  const carried = from === null ? 0 : from.progress;
  return bits === null ? carried : carried | bits[placeIndex];
}

/**
 * True when `a` is at least as good as `b` and has spent no more getting there.
 *
 * Value alone is not safe to prune on. A richer prefix can be worth more and
 * still be a dead end, because it has already used up the very place the rest
 * of the range wanted and no place is visited twice - keep only the best-valued
 * itinerary per (day, place) and the search reliably talks itself out of the
 * good answer. Holding the non-dominated set instead costs almost nothing: it
 * is bounded by the number of distinct stop counts, which is a handful.
 *
 * Two further resources make a state incomparable rather than worse. Progress
 * already made is never a disadvantage, so `a` may only dominate `b` if it has
 * collected everything `b` has - a superset test, not a count: two prefixes
 * that each took in a different pinned town are simply not comparable, and
 * collapsing them by number of bits would throw away one of the two answers.
 * Minutes, normally only a tiebreak because the objective already prices them,
 * become a resource of their own the moment a hard drive cap exists: a
 * cheaper-but-poorer prefix can be the only one that still fits.
 *
 * Ties keep the incumbent, which - because expansion order is fixed - keeps the
 * result reproducible.
 */
function outranks(a: Rank, b: Rank, budgeted: boolean): boolean {
  if (a.stops > b.stops) return false;
  if ((a.progress & b.progress) !== b.progress) return false;
  if (budgeted && a.minutes > b.minutes) return false;
  if (a.value !== b.value) return a.value > b.value;
  return a.minutes <= b.minutes;
}

/** Adds a label, evicting in place the ones it now supersedes. */
function keepLabel(labels: BlockState[], next: BlockState, budgeted: boolean): void {
  let write = 0;
  for (let read = 0; read < labels.length; read++) {
    if (outranks(next, labels[read], budgeted)) continue;
    labels[write] = labels[read];
    write += 1;
  }
  labels.length = write;
  labels.push(next);
}

/**
 * A place already on the itinerary cannot be visited again: two stops sharing a
 * key would collide in the Trip the suggestion is handed into, where addStop()
 * silently drops the duplicate and the day count would no longer add up.
 */
function alreadyVisited(state: BlockState | null, placeIndex: number): boolean {
  for (let node = state; node !== null; node = node.prev) {
    if (node.placeIndex === placeIndex) return true;
  }
  return false;
}

/**
 * Picks the itinerary that covers the whole range and satisfies the objective's
 * constraints.
 *
 * For a loop the leg home is both a requirement and a cost, and it is charged
 * only here rather than inside the search - a state is not pruned for being far
 * from home until it is actually asked to return. It is charged travel time but
 * no MOVE_PENALTY_POINTS: coming home is not another check-in.
 */
function finish(run: BeamRun): BeamOutcome {
  const { ctx, objective } = run;
  let best: FinishedRoute | null = null;
  let hasTerminal = false;

  for (const state of run.open[ctx.dates.length].flat()) {
    hasTerminal = true;
    if ((state.progress & objective.requiredProgress) !== objective.requiredProgress) continue;
    const returnHop = ctx.shape === 'loop' ? ctx.reach.originHop[state.placeIndex] : null;
    if (ctx.shape === 'loop' && returnHop === null) continue;

    const returnMinutes = returnHop === null ? 0 : returnHop.minutes;
    const totalMinutes = state.minutes + returnMinutes;
    if (objective.budgetMinutes !== null && totalMinutes > objective.budgetMinutes) continue;

    const route: FinishedRoute = {
      state,
      returnHop,
      value: state.value - objective.travelWeight * (returnMinutes / MINUTES_PER_HOUR),
      totalMinutes,
      totalKm: state.km + (returnHop === null ? 0 : returnHop.km),
    };
    if (best === null || preferRoute(route, best, ctx) < 0) best = route;
  }
  return { route: best, hasBlock: run.hasBlock, hasTerminal };
}

/**
 * Higher value, then less driving, then place key, then shape.
 *
 * Transitive, and total over everything two itineraries can differ by on
 * screen. States alike down to the start day differ only in the chain behind
 * them, and are left to the stable sort over buildReach's fixed hop order.
 */
function preferState(a: BlockState, b: BlockState, ctx: SearchContext): number {
  if (a.value !== b.value) return b.value - a.value;
  if (a.minutes !== b.minutes) return a.minutes - b.minutes;
  return byPlace(a.placeIndex, b.placeIndex, ctx) || a.stops - b.stops || a.startDay - b.startDay;
}

function preferRoute(a: FinishedRoute, b: FinishedRoute, ctx: SearchContext): number {
  if (a.value !== b.value) return b.value - a.value;
  if (a.totalMinutes !== b.totalMinutes) return a.totalMinutes - b.totalMinutes;
  return preferState(a.state, b.state, ctx);
}

/** The house tiebreak: place key ascending, with the index closing the last gap. */
function byPlace(a: number, b: number, ctx: SearchContext): number {
  const aKey = ctx.places[a].key;
  const bKey = ctx.places[b].key;
  if (aKey !== bKey) return aKey < bKey ? -1 : 1;
  return a - b;
}

function toSuggestion(
  kind: SuggestionKind,
  ctx: SearchContext,
  route: FinishedRoute,
  stayingHomeAvg: number | null,
): Suggestion {
  const chain: BlockState[] = [];
  for (let node: BlockState | null = route.state; node !== null; node = node.prev) chain.push(node);
  chain.reverse();

  const stops = chain.map((block) => ({
    placeKey: ctx.places[block.placeIndex].key,
    place: ctx.places[block.placeIndex].place,
    day: block.startDay + 1,
    nights: block.nights,
    avgScore: block.blockSum / block.nights,
    estimatedMinutes: block.hopMinutes,
    estimatedKm: block.hopKm,
  }));
  const avgScore = route.state.scoreSum / ctx.dates.length;

  return {
    kind,
    stops,
    avgScore,
    totalEstimatedMinutes: route.totalMinutes,
    totalEstimatedKm: route.totalKm,
    vsStayingHome: stayingHomeAvg === null ? 0 : avgScore - stayingHomeAvg,
  };
}

/** Sunnier first, then less driving, then the fixed kind order - unique per kind, so total. */
function preferSunnierThenShorterThenKind(a: Suggestion, b: Suggestion): number {
  if (a.avgScore !== b.avgScore) return b.avgScore - a.avgScore;
  if (a.totalEstimatedMinutes !== b.totalEstimatedMinutes) {
    return a.totalEstimatedMinutes - b.totalEstimatedMinutes;
  }
  return KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind);
}

/**
 * Drops near-duplicates, resolving collisions by KIND_ORDER rather than by score.
 *
 * Survival must not be decided by average score. `go-further` can edge `best-sun`
 * by a rounding margin - measured at the 2026-08-02 re-gate, Munich over 16 days
 * at a 3 h limit produced go-further 60.5 against best-sun 60.4 - and if the
 * higher average is deduped first it absorbs the headline answer, leaving the
 * user a "go further" card with nothing to compare it against. In that case it
 * also meant recommending 9.4 h of driving over 2.5 h for a tenth of a point.
 *
 * So dedupe walks kind order (best-sun, least-driving, go-further): the headline
 * answer can never be removed by an alternative, and the survivors stay in that
 * order for display. Ordering by score instead would have surfaced the same
 * Munich case the wrong way round - a 9.4 h itinerary leading a 2.5 h one on a
 * tenth of a point. The kinds are distinct offers, not ranks: one recommendation,
 * then "less driving", then "if you will go further".
 */
function withoutNearDuplicates(ranked: Suggestion[]): Suggestion[] {
  const byKind = [...ranked].sort(
    (a, b) =>
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
      preferSunnierThenShorterThenKind(a, b),
  );
  const kept: Suggestion[] = [];
  for (const suggestion of byKind) {
    const keys = new Set(suggestion.stops.map((stop) => stop.placeKey));
    if (kept.some((other) => sharedFraction(keys, other) > MAX_SHARED_STOP_FRACTION)) continue;
    kept.push(suggestion);
  }
  return kept;
}

/** How much of `keys` the already-kept suggestion covers. */
function sharedFraction(keys: Set<string>, other: Suggestion): number {
  if (keys.size === 0) return 0;
  let shared = 0;
  for (const stop of other.stops) {
    if (keys.has(stop.placeKey)) shared += 1;
  }
  return shared / keys.size;
}
