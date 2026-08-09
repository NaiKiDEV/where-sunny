import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Airport } from '../core/airports/types';
import { BANNED_COUNTRY_CODES, isBannedPlace, isEffectivelyBanned } from '../core/bannedCountries';
import { DEFAULT_CURRENCY, inferCurrency } from '../core/currency';
import { todayIsoDate } from '../core/dates/horizon';
import type { DateRange } from '../core/dates/range';
import { normalizeDateRange } from '../core/dates/range';
import type { ComfortPrefs } from '../core/scoring/score';
import { DEFAULT_COMFORT } from '../core/scoring/score';
import type { WatchEntry } from '../core/watchlist/watchlist';
import {
  addToWatchlist,
  createWatchEntry,
  prunePastWatches,
  removeFromWatchlist,
  sanitizeWatchlist,
} from '../core/watchlist/watchlist';
import type { Appearance } from '../lib/appearance';
import type { TempUnit, UnitSystem } from '../lib/format';
import type { Suggestion, SolverParams } from '../core/trip/solver';
import type { Trip, TripStop } from '../core/trip/trip';
import {
  addStop,
  moveStopToDay,
  moveStopWithinDay,
  orderByProximity,
  removeStop,
  renameTrip,
} from '../core/trip/trip';
import type { LatLon, Origin, Place, TierId, WindowId } from '../core/types';

export const MAX_PINS = 12;

/** Recent searches ring: newest first, deduped by key, capped at this many. */
export const MAX_RECENT_PLACES = 8;

/**
 * Opening state for the trip solver.
 *
 * `minNights: 2` is a gate finding, not a guess: at 1 the solver reliably buys a
 * few points with a whole extra relocation - a 74-minute drive for a single night
 * to gain 4, and a 16-day Alpine itinerary with six stops and 19.3 hours of
 * driving. 3 h/day is the setting where the sample scenarios produce useful
 * answers; 2 h mostly declines, which is correct but a poor first impression.
 */
export const DEFAULT_SUGGEST_PARAMS: SolverParams = {
  maxDriveMinutesPerDay: 180,
  shape: 'one-way',
  minNights: 2,
};

function generateId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }
}

/** New object without `key` - `removePin` uses it so an unpinned place's open
 * history doesn't linger forever in `watchOpenedAt`. */
function omitKey(record: Record<string, string>, key: string): Record<string, string> {
  const next = { ...record };
  delete next[key];
  return next;
}

function newTrip(name: string | undefined, origin: Origin | null, count: number): Trip {
  return {
    id: generateId(),
    name: name?.trim() || `Trip ${count + 1}`,
    origin: origin ?? undefined,
    stops: [],
    createdAt: new Date().toISOString(),
  };
}

/**
 * 'origin' = pick a starting point; 'explore' = add a place of interest;
 * 'airport' = look up an airport by code or name; 'flights' = flight price
 * search between two airports.
 */
/** The four surfaces the bottom tab bar routes between. */
export type AppTab = 'explore' | 'trips' | 'watching' | 'you';

export type SearchMode = 'origin' | 'explore' | 'airport' | 'flights';

/** Map weather wash: off, a sunshine field, a cloud-&-rain field, or live rain radar. */
export type OverlayMode = 'off' | 'sun' | 'rain' | 'radar';

/**
 * The You screen's own pushed sub-surfaces - passport, currency, home warmth,
 * and the data-sources list each want a full screen rather than reopening the
 * old settings popover, which unmounted the mobile drawer to dodge a vaul
 * focus-trap bug. One nullable field, not four booleans: only one of the four
 * can be open at a time, and `tab` already replaced a parallel `tripsOpen`
 * boolean for exactly this reason - see the `tab` field below.
 */
export type YouDetail = 'passport' | 'currency' | 'warmth' | 'sources';

/** How the wash renders: a per-point soft glow, or an interpolated filled field. */
export type OverlayStyle = 'glow' | 'field';

/** Timeline metadata for one radar frame (tile URLs stay out of the store). */
export interface RadarFrameMeta {
  time: number;
  kind: 'past' | 'forecast';
}

/**
 * Latest live GPS fix while the In-Trip view is active. Heading is course-over-
 * ground (bearing between recent fixes), null when stationary/unknown. Ephemeral -
 * never persisted; MapView reads it to drive the follow camera + heading puck.
 */
export interface NavFrame {
  coord: LatLon;
  /** Degrees clockwise from north; null when we can't infer a direction yet. */
  headingDeg: number | null;
  /** Metres per second; null when the device doesn't report speed. */
  speedMps: number | null;
}

interface AppState {
  origin: Origin | null;
  /** User-picked departure airport for flight links; null = auto (nearest to origin). */
  flightOriginAirport: Airport | null;
  tier: TierId;
  /** The rolling preset followed whenever `dateRange` is null. */
  timeWindow: WindowId;
  /**
   * When the user is actually going, as an inclusive ISO span. Null means
   * "follow `timeWindow`", which keeps a preset rolling with the calendar
   * instead of pinning it to the day it was tapped - see resolveTravelRange in
   * core/dates/presets, the single resolution point.
   */
  dateRange: DateRange | null;
  /** Places + spans the user asked to be reminded about once forecastable. */
  watchlist: WatchEntry[];
  /**
   * ISO timestamp of when a pinned ("watched") place's detail was last opened,
   * keyed by place key - the Watching screen's "Last opened" line. Only
   * tracks currently-pinned places: `removePin` drops the entry with the pin,
   * and a place pinned but never opened simply has none (see `selectPlace`).
   */
  watchOpenedAt: Record<string, string>;
  comfort: ComfortPrefs;
  /** Light, dark, or follow the OS. Applied as data-theme on <html>; see lib/appearance. */
  appearance: Appearance;
  /** Temperature display unit; values are stored in Celsius and converted on render. */
  unit: TempUnit;
  /** Distance/speed/height display system; values are stored metric and converted on render. */
  unitSystem: UnitSystem;
  /** ISO 4217 code for flight price links; seeded from the device locale on first run. */
  currency: string;
  /** ISO 3166-1 alpha-2 passport country for the visa quick-check; null = unset (feature hidden). */
  passportCountry: string | null;
  /**
   * ISO timestamp of the moment a fresh service worker last took over the
   * page - the You screen's "Updated N ago" line (lib/pwa.ts records it on
   * the worker's `activated` statechange). Null until the app has lived
   * through an update while that listener was attached; never backfilled.
   */
  swUpdatedAt: string | null;
  overlay: OverlayMode;
  overlayStyle: OverlayStyle;
  /** Show rain-movement (steering wind) arrows over the map; independent of the wash. */
  windArrows: boolean;
  /** Radar playback timeline (not persisted): the frame list, playhead, and play state. */
  radarFrames: RadarFrameMeta[];
  radarFrameIndex: number;
  radarPlaying: boolean;
  pinned: Place[];
  /** Recently searched/previewed destinations for the explore empty state
   * (persisted; most-recent-first, deduped by key, capped at MAX_RECENT_PLACES). */
  recentPlaces: Place[];
  selectedPlaceKey: string | null;
  /** A searched destination shown in detail without committing (not pinned, not origin). */
  previewPlace: Place | null;
  searchMode: SearchMode | null; // null = search closed
  /** Saved itineraries + which one the cart actions target. */
  trips: Trip[];
  activeTripId: string | null;
  /**
   * Which top-level surface the nav shell is showing (not persisted - a visit
   * starts on Explore). This is the single source of truth for the trips
   * surface too: `tripsOpen` used to be a separate flag, and two fields for one
   * piece of state is how they drift apart.
   */
  tab: AppTab;
  /**
   * Trip suggestions - the solver that sits beside the cart, never replacing it
   * (docs/plans/trip-solver.md). The surface flag and the seed are session-only;
   * only the parameters are worth remembering between visits.
   */
  suggestOpen: boolean; // UI: the suggestions surface is showing (not persisted)
  /** Trip whose existing stops the solver must plan around; null = suggest from scratch. */
  suggestSeedTripId: string | null;
  suggestParams: SolverParams;
  scoreInfoOpen: boolean; // UI: "how the Sunny Score works" sheet is showing (not persisted)
  /** ISO alpha-2 codes the user chose to ban, layered on top of the built-in list. */
  userBannedCountries: string[];
  bannedManagerOpen: boolean; // UI: the banned-countries manager is showing (not persisted)
  /** In-Trip ("follow-me") driving view: a live session, none of it persisted. */
  inTripActive: boolean;
  /** The trip being driven; always one of `trips` while active. */
  inTripTripId: string | null;
  /** Latest live GPS fix; MapView follows it. Null until the first fix lands. */
  navFrame: NavFrame | null;
  /** Whether the camera auto-follows; a manual map pan drops it, the recenter chip restores it. */
  inTripFollowing: boolean;
  setOrigin: (origin: Origin) => void;
  setFlightOriginAirport: (airport: Airport | null) => void;
  setTier: (tier: TierId) => void;
  /**
   * Follow a rolling preset. Also drops any explicit span, both because
   * `timeWindow` is inert while one is set and because that is what makes the
   * preset roll: freezing its dates here would turn "7 days" into a fixed week
   * that reads as partly-past tomorrow and wholly-past next week.
   */
  setTimeWindow: (timeWindow: WindowId) => void;
  /** Set an explicit travel span, frozen until cleared. Reversed or invalid input is ignored. */
  setDateRange: (range: DateRange) => void;
  /** Drop back to the rolling preset. */
  clearDateRange: () => void;
  /** Watch a place for a span; ignored when banned, duplicate, or list is full. */
  addWatch: (place: Place, range: DateRange) => void;
  removeWatch: (id: string) => void;
  /** Drop watched spans that have already finished. */
  pruneWatchlist: () => void;
  setComfort: (comfort: ComfortPrefs) => void;
  setAppearance: (appearance: Appearance) => void;
  setUnit: (unit: TempUnit) => void;
  setUnitSystem: (unitSystem: UnitSystem) => void;
  setCurrency: (currency: string) => void;
  setPassportCountry: (code: string | null) => void;
  setSwUpdatedAt: (timestamp: string) => void;
  setOverlay: (overlay: OverlayMode) => void;
  setOverlayStyle: (style: OverlayStyle) => void;
  setWindArrows: (on: boolean) => void;
  /** Replace the radar frame list, clamping the playhead into the new range. */
  setRadarFrames: (frames: RadarFrameMeta[]) => void;
  setRadarFrameIndex: (index: number) => void;
  setRadarPlaying: (playing: boolean) => void;
  /** Advance the playhead one frame, looping back to the start at the end. */
  stepRadarFrame: () => void;
  addPin: (place: Place) => void;
  removePin: (key: string) => void;
  /** Record a searched/previewed place at the head of the recents list. Banned
   * places are ignored; call it from search picks, not from every map tap. */
  pushRecentPlace: (place: Place) => void;
  /** Empty the recents list - the "Clear" action on the search screen's RECENT label. */
  clearRecentPlaces: () => void;
  selectPlace: (key: string | null) => void;
  setPreviewPlace: (place: Place) => void;
  /** Dismiss whichever detail is open (selected or preview) and return to the list. */
  closeDetail: () => void;
  openSearch: (mode: SearchMode) => void;
  closeSearch: () => void;
  createTrip: (name?: string) => void;
  /** Add a decoded shared trip as a new saved trip and open it. */
  importTrip: (data: { name: string; origin?: Origin; stops: TripStop[] }) => void;
  deleteTrip: (id: string) => void;
  renameActiveTrip: (name: string) => void;
  setActiveTrip: (id: string) => void;
  /** Add a place to the active trip, creating a default trip if none exists (cart add). */
  addToTrip: (place: Place) => void;
  removeFromTrip: (placeKey: string) => void;
  /** Swap a stop with its neighbour inside its own day (the visiting order). */
  moveTripStopWithinDay: (placeKey: string, delta: -1 | 1) => void;
  /** Move a stop to an absolute day; the core clamps to [1, dayCount + 1]. */
  moveTripStopToDay: (placeKey: string, targetDay: number) => void;
  optimizeTripOrder: () => void;
  /** Switch top-level surface. Clears any detail so a tab always lands on itself. */
  setTab: (tab: AppTab) => void;
  /**
   * A single trip's itinerary is open on top of the Trips tab. Lives here rather
   * than inside TripsView because the nav dock has to hide for it: the itinerary
   * is a pushed surface you back out of, not a tab you switch between.
   */
  itineraryOpen: boolean;
  setItineraryOpen: (open: boolean) => void;
  closeTrips: () => void;
  /**
   * Which of You's own pushed surfaces is showing, if any (not persisted - a
   * fresh visit lands on the You screen itself, same reasoning as
   * `itineraryOpen`). `AppNav` reads it to hide the dock the same way it does
   * for a place detail or the itinerary.
   */
  youDetail: YouDetail | null;
  setYouDetail: (detail: YouDetail | null) => void;
  /** Open the suggestions surface. Pass a trip id to plan around its existing stops. */
  openSuggest: (seedTripId?: string | null) => void;
  closeSuggest: () => void;
  setSuggestParams: (next: Partial<SolverParams>) => void;
  /**
   * Turn a suggestion into a saved trip. ALWAYS a new trip, never an overwrite
   * (docs/plans/trip-solver.md, locked decision 4) - it is the only action in the
   * feature capable of destroying hand-built work.
   */
  acceptSuggestion: (suggestion: Suggestion, name?: string) => void;
  openScoreInfo: () => void;
  closeScoreInfo: () => void;
  /** Add a country (ISO alpha-2) to the user's ban list; built-ins and dupes are ignored. */
  addUserBan: (code: string) => void;
  /** Remove one of the user's own bans. Built-in bans can never be removed. */
  removeUserBan: (code: string) => void;
  openBannedManager: () => void;
  closeBannedManager: () => void;
  /** Enter the In-Trip view for a trip; closes any other open surface. */
  enterTripView: (tripId: string) => void;
  /** Leave the In-Trip view and clear the live session. */
  exitTripView: () => void;
  /** Push the latest live GPS fix (no-op when not in a trip). */
  setNavFrame: (frame: NavFrame) => void;
  /** Toggle camera auto-follow (false after a manual pan, true from the recenter chip). */
  setInTripFollowing: (following: boolean) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      origin: null,
      flightOriginAirport: null,
      tier: 'day',
      timeWindow: 'today',
      dateRange: null,
      watchlist: [],
      watchOpenedAt: {},
      comfort: DEFAULT_COMFORT,
      appearance: 'auto',
      unit: 'c',
      unitSystem: 'metric',
      currency: inferCurrency() ?? DEFAULT_CURRENCY,
      passportCountry: null,
      swUpdatedAt: null,
      overlay: 'off',
      overlayStyle: 'field',
      windArrows: false,
      radarFrames: [],
      radarFrameIndex: 0,
      radarPlaying: false,
      pinned: [],
      recentPlaces: [],
      selectedPlaceKey: null,
      previewPlace: null,
      searchMode: null,
      trips: [],
      activeTripId: null,
      tab: 'explore',
      itineraryOpen: false,
      youDetail: null,
      suggestOpen: false,
      suggestSeedTripId: null,
      suggestParams: DEFAULT_SUGGEST_PARAMS,
      scoreInfoOpen: false,
      userBannedCountries: [],
      bannedManagerOpen: false,
      inTripActive: false,
      inTripTripId: null,
      navFrame: null,
      inTripFollowing: true,
      setOrigin: (origin) =>
        // A picked departure airport was chosen relative to the old starting
        // point, so moving home resets it to auto (nearest).
        set({
          origin,
          flightOriginAirport: null,
          selectedPlaceKey: null,
          previewPlace: null,
          searchMode: null,
        }),
      setFlightOriginAirport: (flightOriginAirport) => set({ flightOriginAirport }),
      setTier: (tier) => set({ tier, selectedPlaceKey: null }),
      setTimeWindow: (timeWindow) => set({ timeWindow, dateRange: null, selectedPlaceKey: null }),
      setDateRange: (range) =>
        set((state) => {
          const normalized = normalizeDateRange(range);
          if (!normalized) return state;
          // `timeWindow` deliberately stays put, even when the span happens to
          // equal a preset today: the two are different states tomorrow, and
          // syncing it here would silently rewrite the rolling window the user
          // last chose to come back to.
          return { dateRange: normalized, selectedPlaceKey: null };
        }),
      clearDateRange: () => set({ dateRange: null, selectedPlaceKey: null }),
      addWatch: (place, range) =>
        set((state) => {
          if (isEffectivelyBanned(place, new Set(state.userBannedCountries))) return state;
          const normalized = normalizeDateRange(range);
          if (!normalized) return state;
          const entry = createWatchEntry(place, normalized, new Date().toISOString());
          if (!entry) return state;
          const watchlist = addToWatchlist(state.watchlist, entry, todayIsoDate());
          return watchlist ? { watchlist } : state;
        }),
      removeWatch: (id) =>
        set((state) =>
          state.watchlist.some((e) => e.id === id)
            ? { watchlist: removeFromWatchlist(state.watchlist, id) }
            : state,
        ),
      pruneWatchlist: () =>
        set((state) => {
          const watchlist = prunePastWatches(state.watchlist, todayIsoDate());
          return watchlist.length === state.watchlist.length ? state : { watchlist };
        }),
      setComfort: (comfort) => set({ comfort }),
      setAppearance: (appearance) => set({ appearance }),
      setUnit: (unit) => set({ unit }),
      setUnitSystem: (unitSystem) => set({ unitSystem }),
      setCurrency: (currency) => set({ currency }),
      setPassportCountry: (passportCountry) => set({ passportCountry }),
      setSwUpdatedAt: (swUpdatedAt) => set({ swUpdatedAt }),
      setOverlay: (overlay) => set({ overlay }),
      setOverlayStyle: (overlayStyle) => set({ overlayStyle }),
      setWindArrows: (windArrows) => set({ windArrows }),
      setRadarFrames: (radarFrames) =>
        set((state) => ({
          radarFrames,
          radarFrameIndex:
            radarFrames.length === 0
              ? 0
              : Math.min(state.radarFrameIndex, radarFrames.length - 1),
        })),
      setRadarFrameIndex: (index) =>
        set((state) => {
          if (state.radarFrames.length === 0) return { radarFrameIndex: 0 };
          const clamped = Math.max(0, Math.min(index, state.radarFrames.length - 1));
          return { radarFrameIndex: clamped };
        }),
      setRadarPlaying: (radarPlaying) => set({ radarPlaying }),
      stepRadarFrame: () =>
        set((state) => {
          const count = state.radarFrames.length;
          if (count === 0) return { radarFrameIndex: 0 };
          return { radarFrameIndex: (state.radarFrameIndex + 1) % count };
        }),
      addPin: (place) =>
        set((state) => {
          if (isEffectivelyBanned(place, new Set(state.userBannedCountries))) return state;
          if (state.pinned.some((p) => p.key === place.key) || state.pinned.length >= MAX_PINS) {
            return state;
          }
          return { pinned: [...state.pinned, place] };
        }),
      removePin: (key) =>
        set((state) => {
          if (!state.pinned.some((p) => p.key === key)) return state;
          return {
            pinned: state.pinned.filter((p) => p.key !== key),
            selectedPlaceKey: state.selectedPlaceKey === key ? null : state.selectedPlaceKey,
            watchOpenedAt: omitKey(state.watchOpenedAt, key),
          };
        }),
      pushRecentPlace: (place) =>
        set((state) => {
          if (isEffectivelyBanned(place, new Set(state.userBannedCountries))) return state;
          const withoutDupe = state.recentPlaces.filter((p) => p.key !== place.key);
          return { recentPlaces: [place, ...withoutDupe].slice(0, MAX_RECENT_PLACES) };
        }),
      clearRecentPlaces: () => set({ recentPlaces: [] }),
      selectPlace: (selectedPlaceKey) =>
        set((state) => {
          // Only pinned places are "watched" for this purpose - selectPlace
          // also opens trip stops and sentinels like 'home', which have no
          // presence on the Watching screen and would just grow this map
          // forever if every opened key were recorded.
          const isWatchedPlace =
            selectedPlaceKey !== null && state.pinned.some((p) => p.key === selectedPlaceKey);
          return {
            selectedPlaceKey,
            previewPlace: null,
            watchOpenedAt: isWatchedPlace
              ? { ...state.watchOpenedAt, [selectedPlaceKey]: new Date().toISOString() }
              : state.watchOpenedAt,
          };
        }),
      setPreviewPlace: (previewPlace) =>
        set((state) =>
          isEffectivelyBanned(previewPlace, new Set(state.userBannedCountries))
            ? state
            : { previewPlace, selectedPlaceKey: null, searchMode: null },
        ),
      closeDetail: () => set({ selectedPlaceKey: null, previewPlace: null }),
      openSearch: (searchMode) => set({ searchMode }),
      closeSearch: () => set({ searchMode: null }),
      createTrip: (name) =>
        set((state) => {
          const trip = newTrip(name, state.origin, state.trips.length);
          return { trips: [...state.trips, trip], activeTripId: trip.id, tab: 'trips' as const };
        }),
      importTrip: (data) =>
        set((state) => {
          // A shared trip could carry banned stops; strip them before saving.
          // It could also repeat a placeKey, which addStop refuses but the codec
          // does not: useTripPlan keys its forecasts by placeKey, so a duplicate
          // collapses two rows into one and mis-attributes the second's weather.
          const userCodes = new Set(state.userBannedCountries);
          const seen = new Set<string>();
          const stops = data.stops.filter((stop) => {
            if (isEffectivelyBanned(stop.place, userCodes) || seen.has(stop.placeKey)) return false;
            seen.add(stop.placeKey);
            return true;
          });
          const trip: Trip = {
            id: generateId(),
            name: data.name,
            origin: data.origin,
            stops,
            createdAt: new Date().toISOString(),
          };
          return { trips: [...state.trips, trip], activeTripId: trip.id, tab: 'trips' as const };
        }),
      deleteTrip: (id) =>
        set((state) => {
          const trips = state.trips.filter((t) => t.id !== id);
          const activeTripId = state.activeTripId === id ? (trips[0]?.id ?? null) : state.activeTripId;
          return { trips, activeTripId };
        }),
      renameActiveTrip: (name) =>
        set((state) =>
          state.activeTripId
            ? { trips: state.trips.map((t) => (t.id === state.activeTripId ? renameTrip(t, name) : t)) }
            : state,
        ),
      setActiveTrip: (activeTripId) => set({ activeTripId }),
      addToTrip: (place) =>
        set((state) => {
          if (isEffectivelyBanned(place, new Set(state.userBannedCountries))) return state;
          const hasActive =
            state.activeTripId !== null && state.trips.some((t) => t.id === state.activeTripId);
          if (hasActive) {
            return {
              trips: state.trips.map((t) => (t.id === state.activeTripId ? addStop(t, place) : t)),
            };
          }
          const trip = addStop(newTrip(undefined, state.origin, state.trips.length), place);
          return { trips: [...state.trips, trip], activeTripId: trip.id };
        }),
      removeFromTrip: (placeKey) =>
        set((state) =>
          state.activeTripId
            ? { trips: state.trips.map((t) => (t.id === state.activeTripId ? removeStop(t, placeKey) : t)) }
            : state,
        ),
      moveTripStopWithinDay: (placeKey, delta) =>
        set((state) =>
          state.activeTripId
            ? {
                trips: state.trips.map((t) =>
                  t.id === state.activeTripId ? moveStopWithinDay(t, placeKey, delta) : t,
                ),
              }
            : state,
        ),
      moveTripStopToDay: (placeKey, targetDay) =>
        set((state) =>
          state.activeTripId
            ? {
                trips: state.trips.map((t) =>
                  t.id === state.activeTripId ? moveStopToDay(t, placeKey, targetDay) : t,
                ),
              }
            : state,
        ),
      optimizeTripOrder: () =>
        set((state) => {
          if (!state.activeTripId) return state;
          // Banned stops are hidden from the itinerary, so they must not be
          // sequenced either - otherwise the visible order routes through a
          // stop the user cannot see and looks arbitrary.
          const codes = new Set(state.userBannedCountries);
          const visible = (stop: TripStop) => !isEffectivelyBanned(stop.place, codes);
          return {
            trips: state.trips.map((t) =>
              t.id === state.activeTripId ? orderByProximity(t, visible) : t,
            ),
          };
        }),
      // Leaving a tab drops the suggestions surface and You's own pushed detail
      // with it: both are pushes on top of their tab, so neither must survive a
      // jump to another tab and reappear later.
      setTab: (tab) =>
        set({
          tab,
          selectedPlaceKey: null,
          previewPlace: null,
          suggestOpen: false,
          suggestSeedTripId: null,
          itineraryOpen: false,
          youDetail: null,
          // The search screen keeps the tab dock reachable (it is drawn that way),
          // so a tab tap has to dismiss it - otherwise search stays parked over
          // whichever tab the user just switched to.
          searchMode: null,
        }),
      setItineraryOpen: (itineraryOpen) => set({ itineraryOpen }),
      closeTrips: () =>
        set({ tab: 'explore', suggestOpen: false, suggestSeedTripId: null, itineraryOpen: false }),
      openSuggest: (seedTripId = null) =>
        set({
          suggestOpen: true,
          suggestSeedTripId: seedTripId,
          tab: 'trips',
          selectedPlaceKey: null,
          previewPlace: null,
        }),
      closeSuggest: () => set({ suggestOpen: false, suggestSeedTripId: null }),
      setSuggestParams: (next) =>
        set((state) => ({ suggestParams: { ...state.suggestParams, ...next } })),
      acceptSuggestion: (suggestion, name) => {
        // One stop per day-block, so seq is always 0 - the cart re-stamps both on
        // its first edit anyway (see stampSequence in core/trip/trip.ts).
        const stops: TripStop[] = suggestion.stops.map((stop) => ({
          placeKey: stop.placeKey,
          place: stop.place,
          day: stop.day,
          seq: 0,
        }));

        const state = get();
        const target = state.trips.find((t) => t.id === state.suggestSeedTripId) ?? null;
        // Filling a trip in place is what the user expects - opening the solver
        // from a trip and getting a second one leaves them holding an empty
        // original. But writing back must never lose a stop they placed by hand,
        // so it only happens when the suggestion already contains all of them.
        // A seeded solve satisfies that by construction (mustIncludeKeys pins
        // every stop), so the ordinary path always writes back; the exception is
        // the over-the-cap case, where nothing could be pinned and replacing the
        // stops would silently discard them.
        const suggested = new Set(stops.map((stop) => stop.placeKey));
        const keepsEverything =
          target !== null && target.stops.every((stop) => suggested.has(stop.placeKey));

        if (target !== null && keepsEverything) {
          set({
            trips: state.trips.map((t) => (t.id === target.id ? { ...t, stops } : t)),
            activeTripId: target.id,
            suggestOpen: false,
            suggestSeedTripId: null,
          });
          return;
        }

        // Routed through importTrip so a suggestion gets the same scrubbing a
        // shared trip does - banned places stripped, duplicate keys dropped.
        get().importTrip({
          name: name?.trim() || 'Suggested trip',
          origin: state.origin ?? undefined,
          stops,
        });
        set({ suggestOpen: false, suggestSeedTripId: null });
      },
      setYouDetail: (youDetail) => set({ youDetail }),
      openScoreInfo: () => set({ scoreInfoOpen: true }),
      closeScoreInfo: () => set({ scoreInfoOpen: false }),
      addUserBan: (code) =>
        set((state) => {
          const c = code.trim().toUpperCase();
          if (!/^[A-Z]{2}$/.test(c)) return state;
          if (BANNED_COUNTRY_CODES.has(c) || state.userBannedCountries.includes(c)) return state;
          return { userBannedCountries: [...state.userBannedCountries, c] };
        }),
      removeUserBan: (code) =>
        set((state) => {
          const c = code.trim().toUpperCase();
          if (!state.userBannedCountries.includes(c)) return state;
          return { userBannedCountries: state.userBannedCountries.filter((x) => x !== c) };
        }),
      openBannedManager: () => set({ bannedManagerOpen: true }),
      closeBannedManager: () => set({ bannedManagerOpen: false }),
      enterTripView: (inTripTripId) =>
        set({
          inTripActive: true,
          inTripTripId,
          navFrame: null,
          inTripFollowing: true,
          // Take over the surface: no drawer, detail, search, or menus underneath.
          // The only reachable call site is the "Start trip view" button inside
          // TripItinerary, so `itineraryOpen` (and `tab: 'trips'`) is true right
          // up until this fires. `tab` flips to 'explore' below same as every
          // other tab-leaving transition, but unlike `setTab`/`closeTrips` this
          // used to leave `itineraryOpen`/`suggestOpen` set - AppNav hides the
          // dock for both, and once `exitTripView` drops back to 'explore',
          // nothing on screen ever reads either flag again to clear it. Reset
          // every pushed-surface flag AppNav checks, not just the ones already
          // here, so leaving never orphans one.
          tab: 'explore',
          selectedPlaceKey: null,
          previewPlace: null,
          searchMode: null,
          scoreInfoOpen: false,
          bannedManagerOpen: false,
          itineraryOpen: false,
          suggestOpen: false,
          suggestSeedTripId: null,
          youDetail: null,
        }),
      exitTripView: () =>
        set({ inTripActive: false, inTripTripId: null, navFrame: null, inTripFollowing: true }),
      // Ignore stray fixes once the view has closed so a late watch callback
      // can't resurrect a stale frame after exit.
      setNavFrame: (navFrame) => set((state) => (state.inTripActive ? { navFrame } : state)),
      setInTripFollowing: (inTripFollowing) => set({ inTripFollowing }),
    }),
    {
      name: 'where-sunny-state',
      version: 1,
      partialize: (state) => ({
        origin: state.origin,
        flightOriginAirport: state.flightOriginAirport,
        tier: state.tier,
        timeWindow: state.timeWindow,
        dateRange: state.dateRange,
        watchlist: state.watchlist,
        watchOpenedAt: state.watchOpenedAt,
        comfort: state.comfort,
        appearance: state.appearance,
        unit: state.unit,
        unitSystem: state.unitSystem,
        currency: state.currency,
        passportCountry: state.passportCountry,
        swUpdatedAt: state.swUpdatedAt,
        overlay: state.overlay,
        overlayStyle: state.overlayStyle,
        windArrows: state.windArrows,
        pinned: state.pinned,
        recentPlaces: state.recentPlaces,
        trips: state.trips,
        activeTripId: state.activeTripId,
        // Safe to add: a rehydrated object missing this key keeps the default
        // under the shallow merge. Adding keys is fine; bumping `version` is the
        // thing that silently wipes saved trips (see the note above).
        suggestParams: state.suggestParams,
        userBannedCountries: state.userBannedCountries,
      }),
      // Runs on every rehydration (not gated on version), so previously-saved
      // pins/trips/watches are re-purged whenever the banned list grows. Starts
      // from the default shallow merge, then scrubs banned places out of every
      // saved collection.
      //
      // `dateRange` and `watchlist` were added after v1 shipped, so a blob saved
      // before them simply has no such key and the spread leaves the current
      // default in place. Both are read defensively for that reason - same as
      // `recentPlaces ?? []`. A blob from the build where preset taps froze
      // their dates carries a concrete span here; nothing distinguishes it from
      // a hand-picked one, so it rehydrates as exactly that and one preset tap
      // puts it back on a rolling window.
      //
      // Adding persisted fields this way is what lets the
      // version stay at 1: bumping it with no `migrate` makes zustand log
      // "couldn't be migrated" and hand merge() an undefined blob, which would
      // silently reset the store to defaults and then overwrite the user's real
      // saved trips and pins on the next write.
      merge: (persisted: unknown, current: AppState): AppState => {
        const merged = { ...current, ...(persisted as object) } as AppState;
        const survivingPinned = merged.pinned.filter((p) => !isBannedPlace(p));
        const survivingKeys = new Set(survivingPinned.map((p) => p.key));
        return {
          ...merged,
          pinned: survivingPinned,
          recentPlaces: (merged.recentPlaces ?? []).filter((p) => !isBannedPlace(p)),
          trips: merged.trips.map((trip) => ({
            ...trip,
            stops: trip.stops.filter((stop) => !isBannedPlace(stop.place)),
          })),
          dateRange: normalizeDateRange(merged.dateRange),
          watchlist: sanitizeWatchlist(merged.watchlist),
          // Added after v1 shipped, same defensive-read reasoning as
          // recentPlaces above: an older blob simply has no such key, so
          // `?? {}` covers it. Then scrubbed to the pins that survived the
          // ban filter above, so a removed or now-banned pin's open
          // timestamp doesn't linger in storage forever.
          watchOpenedAt: Object.fromEntries(
            Object.entries(merged.watchOpenedAt ?? {}).filter(([key]) => survivingKeys.has(key)),
          ),
        };
      },
    },
  ),
);
