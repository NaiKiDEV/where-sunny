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


export const MAX_RECENT_PLACES = 8;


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



export type AppTab = 'explore' | 'trips' | 'watching' | 'you';

export type SearchMode = 'origin' | 'explore' | 'airport' | 'flights';


export type OverlayMode = 'off' | 'sun' | 'rain' | 'radar';


export type YouDetail = 'passport' | 'currency' | 'warmth' | 'sources';


export type OverlayStyle = 'glow' | 'field';


export interface RadarFrameMeta {
  time: number;
  kind: 'past' | 'forecast';
}


export interface NavFrame {
  coord: LatLon;
  
  headingDeg: number | null;
  
  speedMps: number | null;
}

interface AppState {
  origin: Origin | null;
  
  flightOriginAirport: Airport | null;
  tier: TierId;
  
  timeWindow: WindowId;
  
  dateRange: DateRange | null;
  
  watchlist: WatchEntry[];
  
  watchOpenedAt: Record<string, string>;
  comfort: ComfortPrefs;
  
  appearance: Appearance;
  
  unit: TempUnit;
  
  unitSystem: UnitSystem;
  
  currency: string;
  
  passportCountry: string | null;
  
  swUpdatedAt: string | null;
  overlay: OverlayMode;
  overlayStyle: OverlayStyle;
  
  windArrows: boolean;
  
  radarFrames: RadarFrameMeta[];
  radarFrameIndex: number;
  radarPlaying: boolean;
  pinned: Place[];
  
  recentPlaces: Place[];
  selectedPlaceKey: string | null;
  
  previewPlace: Place | null;
  searchMode: SearchMode | null; // null = search closed
  
  trips: Trip[];
  activeTripId: string | null;
  
  tab: AppTab;
  
  suggestOpen: boolean; // UI: the suggestions surface is showing (not persisted)
  
  suggestSeedTripId: string | null;
  suggestParams: SolverParams;
  scoreInfoOpen: boolean; // UI: "how the Sunny Score works" sheet is showing (not persisted)
  
  userBannedCountries: string[];
  bannedManagerOpen: boolean; // UI: the banned-countries manager is showing (not persisted)
  
  inTripActive: boolean;
  
  inTripTripId: string | null;
  
  navFrame: NavFrame | null;
  
  inTripFollowing: boolean;
  setOrigin: (origin: Origin) => void;
  setFlightOriginAirport: (airport: Airport | null) => void;
  setTier: (tier: TierId) => void;
  
  setTimeWindow: (timeWindow: WindowId) => void;
  
  setDateRange: (range: DateRange) => void;
  
  clearDateRange: () => void;
  
  addWatch: (place: Place, range: DateRange) => void;
  removeWatch: (id: string) => void;
  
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
  
  setRadarFrames: (frames: RadarFrameMeta[]) => void;
  setRadarFrameIndex: (index: number) => void;
  setRadarPlaying: (playing: boolean) => void;
  
  stepRadarFrame: () => void;
  addPin: (place: Place) => void;
  removePin: (key: string) => void;
  
  pushRecentPlace: (place: Place) => void;
  
  clearRecentPlaces: () => void;
  selectPlace: (key: string | null) => void;
  setPreviewPlace: (place: Place) => void;
  
  closeDetail: () => void;
  openSearch: (mode: SearchMode) => void;
  closeSearch: () => void;
  createTrip: (name?: string) => void;
  
  importTrip: (data: { name: string; origin?: Origin; stops: TripStop[] }) => void;
  deleteTrip: (id: string) => void;
  renameActiveTrip: (name: string) => void;
  setActiveTrip: (id: string) => void;
  
  addToTrip: (place: Place) => void;
  removeFromTrip: (placeKey: string) => void;
  
  moveTripStopWithinDay: (placeKey: string, delta: -1 | 1) => void;
  
  moveTripStopToDay: (placeKey: string, targetDay: number) => void;
  optimizeTripOrder: () => void;
  
  setTab: (tab: AppTab) => void;
  
  itineraryOpen: boolean;
  setItineraryOpen: (open: boolean) => void;
  closeTrips: () => void;
  
  youDetail: YouDetail | null;
  setYouDetail: (detail: YouDetail | null) => void;
  
  openSuggest: (seedTripId?: string | null) => void;
  closeSuggest: () => void;
  setSuggestParams: (next: Partial<SolverParams>) => void;
  
  acceptSuggestion: (suggestion: Suggestion, name?: string) => void;
  openScoreInfo: () => void;
  closeScoreInfo: () => void;
  
  addUserBan: (code: string) => void;
  
  removeUserBan: (code: string) => void;
  openBannedManager: () => void;
  closeBannedManager: () => void;
  
  enterTripView: (tripId: string) => void;
  
  exitTripView: () => void;
  
  setNavFrame: (frame: NavFrame) => void;
  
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
          
          
          
          const codes = new Set(state.userBannedCountries);
          const visible = (stop: TripStop) => !isEffectivelyBanned(stop.place, codes);
          return {
            trips: state.trips.map((t) =>
              t.id === state.activeTripId ? orderByProximity(t, visible) : t,
            ),
          };
        }),
      
      
      
      setTab: (tab) =>
        set({
          tab,
          selectedPlaceKey: null,
          previewPlace: null,
          suggestOpen: false,
          suggestSeedTripId: null,
          itineraryOpen: false,
          youDetail: null,
          
          
          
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
        
        
        const stops: TripStop[] = suggestion.stops.map((stop) => ({
          placeKey: stop.placeKey,
          place: stop.place,
          day: stop.day,
          seq: 0,
        }));

        const state = get();
        const target = state.trips.find((t) => t.id === state.suggestSeedTripId) ?? null;
        
        
        
        
        
        
        
        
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
        
        
        
        suggestParams: state.suggestParams,
        userBannedCountries: state.userBannedCountries,
      }),
      
      
      
      
      
      
      
      
      
      
      
      
      
      
      
      
      
      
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
          
          
          
          
          
          watchOpenedAt: Object.fromEntries(
            Object.entries(merged.watchOpenedAt ?? {}).filter(([key]) => survivingKeys.has(key)),
          ),
        };
      },
    },
  ),
);
