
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
  scoreByDate: (number | null)[];
}

export interface SolverParams {
  maxDriveMinutesPerDay: number;
  shape: TripShape;
  minNights: number;
  mustIncludeKeys?: string[];
}

export interface SolverInput {
  origin: Origin;
  originScoreByDate: (number | null)[];
  dates: string[];
  places: SolverPlace[];
  params: SolverParams;
}

export interface SuggestedStop {
  placeKey: string;
  place: Place;
  day: number;
  nights: number;
  avgScore: number;
  estimatedMinutes: number;
  estimatedKm: number;
}

export interface Suggestion {
  kind: SuggestionKind;
  stops: SuggestedStop[];
  avgScore: number;
  totalEstimatedMinutes: number;
  totalEstimatedKm: number;
  vsStayingHome: number;
}

export interface SolverResult {
  suggestions: Suggestion[];
  stayingHomeAvg: number | null;
  declineReason: DeclineReason | null;
}

const MINUTES_PER_HOUR = 60;

const BEAM_WIDTH = 200;

const BEAM_TOTAL_WIDTH = BEAM_WIDTH * 2;

const MIN_CLASS_BEAM_WIDTH = 32;

const BEST_SUN_TRAVEL_WEIGHT = 4;

const LEAST_DRIVING_TRAVEL_WEIGHT = 8;

const MOVE_PENALTY_POINTS = 10;

const LEAST_DRIVING_DRIVE_FRACTION = 0.6;

const GO_FURTHER_FAR_FRACTION = 0.5;

export const MUST_INCLUDE_MAX_KEYS: number = 6;

const FAR_BIT = 1;

const MIN_GAIN_VS_STAYING_HOME = 5;

const MAX_SHARED_STOP_FRACTION = 0.5;

const KIND_ORDER: SuggestionKind[] = ['best-sun', 'least-driving', 'go-further'];

interface Hop {
  index: number;
  minutes: number;
  km: number;
}

interface Reach {
  fromOrigin: Hop[];
  neighbours: Hop[][];
  originHop: (Hop | null)[];
}

interface PlaceIndex {
  prefix: Float64Array;
  scoreable: Uint8Array;
}

interface MustInclude {
  bitByPlace: Int32Array | null;
  mask: number;
}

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

interface ProgressPlan {
  progressBits: Int32Array | null;
  requiredProgress: number;
}

interface Objective extends ProgressPlan {
  travelWeight: number;
  budgetMinutes: number | null;
}

interface Rank {
  stops: number;
  value: number;
  minutes: number;
  progress: number;
}

interface BlockState extends Rank {
  placeIndex: number;
  startDay: number;
  nights: number;
  blockSum: number;
  scoreSum: number;
  km: number;
  hopMinutes: number;
  hopKm: number;
  prev: BlockState | null;
}

interface FinishedRoute {
  state: BlockState;
  returnHop: Hop | null;
  value: number;
  totalMinutes: number;
  totalKm: number;
}

interface BeamRun {
  ctx: SearchContext;
  objective: Objective;
  open: BlockState[][][];
  hasBlock: boolean;
}

interface BeamOutcome {
  route: FinishedRoute | null;
  hasBlock: boolean;
  hasTerminal: boolean;
}

interface KindOutcome {
  kind: SuggestionKind;
  outcome: BeamOutcome;
}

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

function addBlocks(run: BeamRun, from: BlockState | null, day: number, hop: Hop): void {
  const { ctx, objective } = run;
  const index = ctx.indexes[hop.index];
  const maxNights = ctx.dates.length - day;
  const minutes = (from === null ? 0 : from.minutes) + hop.minutes;
  if (objective.budgetMinutes !== null && minutes > objective.budgetMinutes) return;

  const hopCost = objective.travelWeight * (hop.minutes / MINUTES_PER_HOUR);
  const baseValue = (from === null ? 0 : from.value - MOVE_PENALTY_POINTS) - hopCost;
  const stops = (from === null ? 0 : from.stops) + 1;
  const progress = progressAfter(objective.progressBits, from, hop.index);
  const budgeted = objective.budgetMinutes !== null;

  for (let nights = 1; nights <= maxNights; nights++) {
    if (index.scoreable[day + nights - 1] === 0) break;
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

function canStillQualify(run: BeamRun, progress: number, endDay: number): boolean {
  const missing = run.objective.requiredProgress & ~progress;
  if (missing === 0) return true;
  const left = run.ctx.dates.length - endDay;
  if (left === 0) return true;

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

function progressAfter(
  bits: Int32Array | null,
  from: BlockState | null,
  placeIndex: number,
): number {
  const carried = from === null ? 0 : from.progress;
  return bits === null ? carried : carried | bits[placeIndex];
}

function outranks(a: Rank, b: Rank, budgeted: boolean): boolean {
  if (a.stops > b.stops) return false;
  if ((a.progress & b.progress) !== b.progress) return false;
  if (budgeted && a.minutes > b.minutes) return false;
  if (a.value !== b.value) return a.value > b.value;
  return a.minutes <= b.minutes;
}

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

function alreadyVisited(state: BlockState | null, placeIndex: number): boolean {
  for (let node = state; node !== null; node = node.prev) {
    if (node.placeIndex === placeIndex) return true;
  }
  return false;
}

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

function preferSunnierThenShorterThenKind(a: Suggestion, b: Suggestion): number {
  if (a.avgScore !== b.avgScore) return b.avgScore - a.avgScore;
  if (a.totalEstimatedMinutes !== b.totalEstimatedMinutes) {
    return a.totalEstimatedMinutes - b.totalEstimatedMinutes;
  }
  return KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind);
}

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

function sharedFraction(keys: Set<string>, other: Suggestion): number {
  if (keys.size === 0) return 0;
  let shared = 0;
  for (const stop of other.stops) {
    if (keys.has(stop.placeKey)) shared += 1;
  }
  return shared / keys.size;
}
